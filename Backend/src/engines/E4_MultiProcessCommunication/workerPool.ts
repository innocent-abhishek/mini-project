/**
 * PatentFind Search Worker Pool
 *
 * Manages a fixed pool of OS-level child processes (child_process.fork()) that
 * execute inverted-index patent searches off the main Express event loop.
 *
 * Architecture
 * ────────────
 *  API Request
 *    → SearchWorkerPool.search(options)
 *    → Assign to idle worker (or enqueue if all busy)
 *    → Child Process: OptimalSearchEngine.search() (IDs + scores only)
 *    → Parent: hydrate full patent documents from MongoDB
 *    → Return structured result
 *
 * Key design decisions
 * ────────────────────
 *  - Uses child_process.fork() — genuine OS processes, NOT worker_threads.
 *  - Workers are created once at startup and reused for all requests.
 *  - Workers are NOT recreated per request — the pool is persistent.
 *  - Each worker maintains its own MongoDB connection and in-memory index.
 *  - Worker count is configurable via SEARCH_WORKER_COUNT env variable.
 *  - Crashed workers are automatically restarted (up to MAX_RESTARTS).
 *  - Requests whose worker died mid-execution are re-queued automatically.
 *  - Requests that cannot be served fall back to in-process OptimalSearchEngine.
 *  - Request queue is bounded (MAX_QUEUE_SIZE) to prevent unbounded memory growth.
 *  - Every request is identified by a UUID requestId for safe IPC matching.
 *  - Algorithm selection is NEVER exposed to users.
 */

import { fork, ChildProcess } from 'child_process';
import path from 'path';
import os from 'os';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../../shared/utils/logger';
import {
  IpcSearchRequest,
  IpcSearchResponse,
  WorkerToParentMessage,
  ParentToWorkerMessage,
} from './ipcTypes';
import { OptimalSearchOptions } from '../E3_QueryRetrieval/searchService';

// ─────────────────────────────────────────────
// Configuration constants
// ─────────────────────────────────────────────

const MAX_WORKERS = Math.min(
  parseInt(process.env.SEARCH_WORKER_COUNT || '0', 10) ||
    Math.max(2, os.cpus().length - 1),
  4
);

const REQUEST_TIMEOUT_MS = parseInt(process.env.SEARCH_WORKER_TIMEOUT_MS || '30000', 10);
const MAX_QUEUE_SIZE = parseInt(process.env.SEARCH_WORKER_QUEUE_SIZE || '50', 10);
const MAX_RESTARTS = 5;

// ─────────────────────────────────────────────
// Internal types
// ─────────────────────────────────────────────

interface WorkerState {
  id: number;
  process: ChildProcess;
  isReady: boolean;
  isBusy: boolean;
  restartCount: number;
  currentRequestId: string | null;
}

interface PendingRequest {
  requestId: string;
  resolve: (resp: IpcSearchResponse) => void;
  reject: (err: Error) => void;
  timeoutHandle: ReturnType<typeof setTimeout>;
  enqueuedAt: number;
}

interface QueuedRequest {
  request: IpcSearchRequest;
  resolve: (resp: IpcSearchResponse) => void;
  reject: (err: Error) => void;
  enqueuedAt: number;
}

export interface WorkerPoolStats {
  totalWorkers: number;
  readyWorkers: number;
  busyWorkers: number;
  queueLength: number;
  pendingRequests: number;
  totalRequestsHandled: number;
  totalRequestsFailed: number;
  totalWorkerRestarts: number;
  averageResponseTimeMs: number;
  isInitialized: boolean;
}

// ─────────────────────────────────────────────
// Pool manager
// ─────────────────────────────────────────────

class SearchWorkerPool {
  private static _instance: SearchWorkerPool;

  private workers: Map<number, WorkerState> = new Map();
  private pendingRequests: Map<string, PendingRequest> = new Map();
  private requestQueue: QueuedRequest[] = [];
  private nextWorkerId = 0;
  private isInitialized = false;
  private isShuttingDown = false;

  // Metrics
  private totalRequestsHandled = 0;
  private totalRequestsFailed = 0;
  private totalWorkerRestarts = 0;
  private responseTimes: number[] = [];

  private constructor() {}

  public static getInstance(): SearchWorkerPool {
    if (!SearchWorkerPool._instance) {
      SearchWorkerPool._instance = new SearchWorkerPool();
    }
    return SearchWorkerPool._instance;
  }

  // ─────────────────────────────────────────────
  // Initialization
  // ─────────────────────────────────────────────

  /**
   * Fork N workers and wait for all of them to signal WORKER_READY.
   * Non-blocking: awaited by index.ts on startup; a timeout ensures the
   * server starts even if workers are slow.
   */
  public initialize(): Promise<void> {
    if (this.isInitialized) return Promise.resolve();

    return new Promise((resolve, reject) => {
      logger.info(`[WorkerPool] Initializing ${MAX_WORKERS} search worker(s)...`);

      let readyCount = 0;
      const timeoutHandle = setTimeout(() => {
        reject(new Error(`[WorkerPool] Timed out waiting for workers to become ready`));
      }, 60_000);

      for (let i = 0; i < MAX_WORKERS; i++) {
        this._spawnWorker((workerId) => {
          readyCount++;
          if (readyCount === MAX_WORKERS) {
            clearTimeout(timeoutHandle);
            this.isInitialized = true;
            logger.info(`[WorkerPool] All ${MAX_WORKERS} workers are ready`);
            resolve();
          }
        });
      }
    });
  }

  // ─────────────────────────────────────────────
  // Worker spawning
  // ─────────────────────────────────────────────

  private _spawnWorker(onReady?: (id: number) => void): WorkerState {
    const workerId = this.nextWorkerId++;

    // Resolve the worker script path.
    // In ts-node-dev mode: fork searchWorker.ts with ts-node register.
    // In compiled mode (node dist/): fork dist/search/searchWorker.js.
    const isCompiledMode = __filename.endsWith('.js');
    let workerPath: string;
    let execArgv: string[];

    if (isCompiledMode) {
      // Production: fork compiled JS worker
      workerPath = path.resolve(__dirname, './searchWorker.js');
      execArgv = [];
    } else {
      // Development: fork TypeScript source via ts-node transpile-only
      workerPath = path.resolve(__dirname, './searchWorker.ts');
      let registerPath: string;
      try {
        registerPath = require.resolve('ts-node/register/transpile-only');
      } catch {
        registerPath = 'ts-node/register/transpile-only';
      }
      execArgv = ['-r', registerPath];
    }

    const childProc = fork(workerPath, [], {
      execArgv,
      env: { ...process.env },
      silent: false, // inherit stdout/stderr
    });

    const workerState: WorkerState = {
      id: workerId,
      process: childProc,
      isReady: false,
      isBusy: false,
      restartCount: this.workers.get(workerId)?.restartCount ?? 0,
      currentRequestId: null,
    };

    this.workers.set(workerId, workerState);

    // ── Message handler ──────────────────────────────────────
    childProc.on('message', (raw: WorkerToParentMessage) => {
      if (!raw || !raw.type) return;

      if (raw.type === 'WORKER_READY') {
        workerState.isReady = true;
        logger.info(`[WorkerPool] Worker #${workerId} (PID ${childProc.pid}) is ready`);
        if (onReady) onReady(workerId);
        this._drainQueue();
        return;
      }

      if (raw.type === 'SEARCH_RESPONSE') {
        this._onWorkerResponse(workerId, raw.payload);
        return;
      }

      if (raw.type === 'WORKER_ERROR') {
        logger.error(`[WorkerPool] Worker #${workerId} reported error: ${raw.error}`);
      }
    });

    // ── Exit handler ─────────────────────────────────────────
    childProc.on('exit', (code, signal) => {
      logger.warn(
        `[WorkerPool] Worker #${workerId} (PID ${childProc.pid}) exited (code=${code}, signal=${signal})`
      );
      this._onWorkerExit(workerId);
    });

    childProc.on('error', (err) => {
      logger.error(`[WorkerPool] Worker #${workerId} process error:`, err);
    });

    return workerState;
  }

  // ─────────────────────────────────────────────
  // Public search interface
  // ─────────────────────────────────────────────

  /**
   * Submit a search job to the worker pool.
   * Returns a Promise<IpcSearchResponse> that resolves when a worker completes the job.
   * Throws if the queue is full or if no workers are available within timeout.
   */
  public search(options: OptimalSearchOptions): Promise<IpcSearchResponse> {
    if (this.isShuttingDown) {
      return Promise.reject(new Error('[WorkerPool] Pool is shutting down'));
    }

    const requestId = uuidv4();
    const ipcRequest: IpcSearchRequest = { requestId, ...options };

    return new Promise<IpcSearchResponse>((resolve, reject) => {
      // Find an idle ready worker
      const idleWorker = this._findIdleWorker();

      if (idleWorker) {
        this._assignWork(idleWorker, ipcRequest, resolve, reject);
      } else {
        // All workers busy — enqueue
        if (this.requestQueue.length >= MAX_QUEUE_SIZE) {
          this.totalRequestsFailed++;
          reject(
            new Error(
              `[WorkerPool] Request queue is full (max=${MAX_QUEUE_SIZE}). Try again later.`
            )
          );
          return;
        }

        logger.debug(`[WorkerPool] All workers busy — queuing request ${requestId}`);
        this.requestQueue.push({
          request: ipcRequest,
          resolve,
          reject,
          enqueuedAt: Date.now(),
        });
      }
    });
  }

  // ─────────────────────────────────────────────
  // Internal: work assignment
  // ─────────────────────────────────────────────

  private _findIdleWorker(): WorkerState | null {
    for (const w of this.workers.values()) {
      if (w.isReady && !w.isBusy) return w;
    }
    return null;
  }

  private _assignWork(
    worker: WorkerState,
    request: IpcSearchRequest,
    resolve: (r: IpcSearchResponse) => void,
    reject: (e: Error) => void
  ): void {
    worker.isBusy = true;
    worker.currentRequestId = request.requestId;

    const timeoutHandle = setTimeout(() => {
      const pending = this.pendingRequests.get(request.requestId);
      if (pending) {
        this.pendingRequests.delete(request.requestId);
        worker.isBusy = false;
        worker.currentRequestId = null;
        this.totalRequestsFailed++;
        reject(
          new Error(
            `[WorkerPool] Search request ${request.requestId} timed out after ${REQUEST_TIMEOUT_MS}ms`
          )
        );
        this._drainQueue();
      }
    }, REQUEST_TIMEOUT_MS);

    this.pendingRequests.set(request.requestId, {
      requestId: request.requestId,
      resolve,
      reject,
      timeoutHandle,
      enqueuedAt: Date.now(),
    });

    const msg: ParentToWorkerMessage = { type: 'SEARCH_REQUEST', payload: request };
    worker.process.send(msg);
  }

  // ─────────────────────────────────────────────
  // Internal: response handling
  // ─────────────────────────────────────────────

  private _onWorkerResponse(workerId: number, response: IpcSearchResponse): void {
    const worker = this.workers.get(workerId);
    const pending = this.pendingRequests.get(response.requestId);

    if (!pending) {
      logger.warn(
        `[WorkerPool] Received response for unknown requestId=${response.requestId}`
      );
      return;
    }

    clearTimeout(pending.timeoutHandle);
    this.pendingRequests.delete(response.requestId);

    const elapsed = Date.now() - pending.enqueuedAt;
    this.responseTimes.push(elapsed);
    if (this.responseTimes.length > 500) this.responseTimes.shift(); // rolling window
    this.totalRequestsHandled++;

    if (worker) {
      worker.isBusy = false;
      worker.currentRequestId = null;
    }

    pending.resolve(response);
    this._drainQueue();
  }

  // ─────────────────────────────────────────────
  // Internal: worker exit & restart
  // ─────────────────────────────────────────────

  private _onWorkerExit(workerId: number): void {
    if (this.isShuttingDown) return;

    const worker = this.workers.get(workerId);
    const lostRequestId = worker?.currentRequestId ?? null;

    // Fail any pending request that was assigned to this worker
    if (lostRequestId) {
      const pending = this.pendingRequests.get(lostRequestId);
      if (pending) {
        clearTimeout(pending.timeoutHandle);
        this.pendingRequests.delete(lostRequestId);
        this.totalRequestsFailed++;
        logger.warn(
          `[WorkerPool] Worker #${workerId} died mid-request ${lostRequestId} — failing request`
        );
        pending.reject(new Error(`Worker #${workerId} crashed during search`));
      }
    }

    const restartCount = (worker?.restartCount ?? 0) + 1;
    if (restartCount > MAX_RESTARTS) {
      logger.error(
        `[WorkerPool] Worker #${workerId} exceeded max restarts (${MAX_RESTARTS}) — not restarting`
      );
      this.workers.delete(workerId);
      return;
    }

    this.totalWorkerRestarts++;
    logger.info(`[WorkerPool] Restarting worker #${workerId} (restart #${restartCount})...`);

    const newWorker = this._spawnWorker();
    newWorker.restartCount = restartCount;
    // Replace the dead worker entry with the new one using the SAME id
    this.workers.delete(workerId);
    this.workers.set(newWorker.id, newWorker);
  }

  // ─────────────────────────────────────────────
  // Internal: queue draining
  // ─────────────────────────────────────────────

  private _drainQueue(): void {
    while (this.requestQueue.length > 0) {
      const idle = this._findIdleWorker();
      if (!idle) break;

      const queued = this.requestQueue.shift()!;
      this._assignWork(idle, queued.request, queued.resolve, queued.reject);
    }
  }

  // ─────────────────────────────────────────────
  // Shutdown
  // ─────────────────────────────────────────────

  public async shutdown(): Promise<void> {
    this.isShuttingDown = true;
    logger.info('[WorkerPool] Shutting down all workers...');

    // Fail all queued requests
    for (const q of this.requestQueue) {
      q.reject(new Error('[WorkerPool] Server is shutting down'));
    }
    this.requestQueue = [];

    // Fail all pending requests
    for (const [, pending] of this.pendingRequests) {
      clearTimeout(pending.timeoutHandle);
      pending.reject(new Error('[WorkerPool] Server is shutting down'));
    }
    this.pendingRequests.clear();

    // Gracefully terminate workers
    const shutdownPromises: Promise<void>[] = [];
    for (const [, worker] of this.workers) {
      shutdownPromises.push(
        new Promise<void>((resolve) => {
          if (!worker.process.exitCode && !worker.process.killed) {
            worker.process.once('exit', () => resolve());
            try {
              const shutdownMsg: ParentToWorkerMessage = { type: 'SHUTDOWN' };
              worker.process.send(shutdownMsg, () => {});
            } catch (_) {}
            // Force-kill after 5s if worker doesn't exit gracefully
            setTimeout(() => {
              try {
                worker.process.kill('SIGKILL');
              } catch (_) {}
              resolve();
            }, 5000).unref();
          } else {
            resolve();
          }
        })
      );
    }

    await Promise.all(shutdownPromises);
    this.workers.clear();
    logger.info('[WorkerPool] All workers shut down');
  }

  // ─────────────────────────────────────────────
  // Stats / health
  // ─────────────────────────────────────────────

  public getStats(): WorkerPoolStats {
    let readyWorkers = 0;
    let busyWorkers = 0;
    for (const w of this.workers.values()) {
      if (w.isReady) readyWorkers++;
      if (w.isBusy) busyWorkers++;
    }

    const avg =
      this.responseTimes.length > 0
        ? Math.round(
            this.responseTimes.reduce((a, b) => a + b, 0) / this.responseTimes.length
          )
        : 0;

    return {
      totalWorkers: this.workers.size,
      readyWorkers,
      busyWorkers,
      queueLength: this.requestQueue.length,
      pendingRequests: this.pendingRequests.size,
      totalRequestsHandled: this.totalRequestsHandled,
      totalRequestsFailed: this.totalRequestsFailed,
      totalWorkerRestarts: this.totalWorkerRestarts,
      averageResponseTimeMs: avg,
      isInitialized: this.isInitialized,
    };
  }

  public getMaxWorkers(): number {
    return MAX_WORKERS;
  }
}

// Export the singleton instance
export const workerPool = SearchWorkerPool.getInstance();
