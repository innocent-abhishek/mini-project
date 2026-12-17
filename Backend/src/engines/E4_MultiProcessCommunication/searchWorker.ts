/**
 * PatentFind Search Worker Process
 *
 * This file is the entry point for each child process spawned by the worker pool.
 * It is forked via child_process.fork() — it runs as a fully independent OS-level
 * process with its own V8 heap, event loop, and PostgreSQL connection pool.
 */

import dotenv from 'dotenv';
dotenv.config();

if (!process.env.PG_POOL_MAX) {
  process.env.PG_POOL_MAX = '5';
}

import { connectDatabase, disconnectDatabase, getDatabaseName } from '../E1_DataManagement/database/database';
import { logger } from '../../shared/utils/logger';
import { searchIndexService } from '../E2_IndexingMapping/indexService';
import { OptimalSearchEngine } from '../E3_QueryRetrieval/searchService';
import {
  ParentToWorkerMessage,
  WorkerToParentMessage,
  IpcSearchRequest,
  IpcSearchResponse,
} from './ipcTypes';

function sendToParent(msg: WorkerToParentMessage): void {
  if (process.send) {
    process.send(msg);
  }
}

/** Map OptimalSearchEngine result to the serialisable IPC payload */
async function executeSearch(req: IpcSearchRequest): Promise<IpcSearchResponse> {
  try {
    const result = await OptimalSearchEngine.search({
      query: req.query,
      page: req.page,
      limit: req.limit,
      sort: req.sort,
      jurisdiction: req.jurisdiction,
      publicationYear: req.publicationYear,
      minYear: req.minYear,
      maxYear: req.maxYear,
      applicant: req.applicant,
      inventor: req.inventor,
      cpc: req.cpc,
      ipcr: req.ipcr,
      legalStatus: req.legalStatus,
      documentType: req.documentType,
      fullText: req.fullText,
      fromDate: req.fromDate,
      toDate: req.toDate,
      applicationFromDate: req.applicationFromDate,
      applicationToDate: req.applicationToDate,
      applicationNumber: req.applicationNumber,
      publicationNumber: req.publicationNumber,
      priorityNumber: req.priorityNumber,
      assignee: req.assignee,
      skipDocFetch: true,
    });

    if (!result.success || !result.data) {
      return {
        requestId: req.requestId,
        success: false,
        error: result.message || 'Search failed in worker',
      };
    }

    return {
      requestId: req.requestId,
      success: true,
      data: {
        patentIds: result.data.patentIds || [],
        scores: result.data.scores || {},
        matchedTerms: result.data.matchedTerms || {},
        total: result.data.total,
        positiveTerms: result.data.positiveTerms,
        metrics: {
          ...result.data.metrics,
          searchEngine: 'OPTIMAL',
        },
      },
    };
  } catch (err: any) {
    logger.error(`[Worker] Search execution error for requestId=${req.requestId}:`, err);
    return {
      requestId: req.requestId,
      success: false,
      error: err?.message || 'Unknown worker error',
    };
  }
}

process.on('message', async (msg: ParentToWorkerMessage) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'SHUTDOWN') {
    logger.info('[Worker] Received SHUTDOWN — disconnecting and exiting');
    try {
      await disconnectDatabase();
    } catch (_) {}
    process.exit(0);
  }

  if (msg.type === 'SEARCH_REQUEST') {
    const response = await executeSearch(msg.payload);
    sendToParent({ type: 'SEARCH_RESPONSE', payload: response });
  }
});

async function workerMain(): Promise<void> {
  try {
    await connectDatabase();
    logger.info(`[Worker PID=${process.pid}] PostgreSQL connected to database: ${getDatabaseName()}`);

    await searchIndexService.initialize();
    const status = searchIndexService.getStatus();
    logger.info(
      `[Worker PID=${process.pid}] Index initialized — ${status.totalTerms} terms, ${status.documentCount} patents`
    );

    sendToParent({ type: 'WORKER_READY' });
  } catch (err: any) {
    logger.error(`[Worker PID=${process.pid}] Startup failed:`, err);
    sendToParent({ type: 'WORKER_ERROR', error: err?.message || 'Worker startup failed' });
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  logger.info(`[Worker PID=${process.pid}] SIGTERM received — shutting down`);
  try {
    await disconnectDatabase();
  } catch (_) {}
  process.exit(0);
});

process.on('uncaughtException', (err) => {
  logger.error(`[Worker PID=${process.pid}] Uncaught exception:`, err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error(`[Worker PID=${process.pid}] Unhandled rejection:`, reason);
  process.exit(1);
});

workerMain();
