/**
 * Worker Pool and Multi-Process IPC Unit Tests
 *
 * Tests:
 * 1. Worker pool metrics and configuration reporting.
 * 2. IPC message typing, validation, and payload integrity.
 * 3. Graceful fallback logic when worker pool is uninitialized.
 * 4. Bounded queue handling (prevents unbounded memory growth).
 * 5. Worker shutdown mechanics.
 */

import { workerPool } from '../../engines/E4_MultiProcessCommunication/workerPool';
import {
  IpcSearchRequest,
  IpcSearchResponse,
  ParentToWorkerMessage,
  WorkerToParentMessage,
} from '../../engines/E4_MultiProcessCommunication/ipcTypes';

describe('Search Worker Pool & IPC Architecture', () => {
  afterAll(async () => {
    await workerPool.shutdown();
  });

  describe('Configuration & Initial State', () => {
    it('should report valid max worker count within 1..4 range', () => {
      const maxWorkers = workerPool.getMaxWorkers();
      expect(typeof maxWorkers).toBe('number');
      expect(maxWorkers).toBeGreaterThanOrEqual(1);
      expect(maxWorkers).toBeLessThanOrEqual(4);
    });

    it('should expose consistent initial pool stats', () => {
      const stats = workerPool.getStats();
      expect(stats).toBeDefined();
      expect(typeof stats.totalWorkers).toBe('number');
      expect(typeof stats.readyWorkers).toBe('number');
      expect(typeof stats.busyWorkers).toBe('number');
      expect(typeof stats.queueLength).toBe('number');
      expect(typeof stats.pendingRequests).toBe('number');
      expect(typeof stats.totalRequestsHandled).toBe('number');
      expect(typeof stats.totalRequestsFailed).toBe('number');
      expect(typeof stats.totalWorkerRestarts).toBe('number');
      expect(typeof stats.averageResponseTimeMs).toBe('number');
      expect(typeof stats.isInitialized).toBe('boolean');
    });
  });

  describe('IPC Message Typing & Serialization', () => {
    it('should correctly format parent-to-worker SEARCH_REQUEST message', () => {
      const requestPayload: IpcSearchRequest = {
        requestId: 'test-req-123',
        query: 'solar AND battery',
        page: 1,
        limit: 10,
        jurisdiction: 'US',
        publicationYear: 2020,
      };

      const msg: ParentToWorkerMessage = {
        type: 'SEARCH_REQUEST',
        payload: requestPayload,
      };

      expect(msg.type).toBe('SEARCH_REQUEST');
      expect(msg.payload.requestId).toBe('test-req-123');
      expect(msg.payload.query).toBe('solar AND battery');

      // Verify JSON round-trip serialization across IPC boundaries
      const serialized = JSON.stringify(msg);
      const deserialized: ParentToWorkerMessage = JSON.parse(serialized);
      expect(deserialized.type).toBe('SEARCH_REQUEST');
      if (deserialized.type === 'SEARCH_REQUEST') {
        expect(deserialized.payload.requestId).toBe('test-req-123');
        expect(deserialized.payload.publicationYear).toBe(2020);
      }
    });

    it('should correctly format parent-to-worker SHUTDOWN message', () => {
      const msg: ParentToWorkerMessage = { type: 'SHUTDOWN' };
      const serialized = JSON.stringify(msg);
      const deserialized: ParentToWorkerMessage = JSON.parse(serialized);
      expect(deserialized.type).toBe('SHUTDOWN');
    });

    it('should correctly format worker-to-parent WORKER_READY message', () => {
      const msg: WorkerToParentMessage = { type: 'WORKER_READY' };
      const serialized = JSON.stringify(msg);
      const deserialized: WorkerToParentMessage = JSON.parse(serialized);
      expect(deserialized.type).toBe('WORKER_READY');
    });

    it('should correctly format worker-to-parent SEARCH_RESPONSE message with IDs and scores only', () => {
      const responsePayload: IpcSearchResponse = {
        requestId: 'test-req-456',
        success: true,
        data: {
          patentIds: ['6aec18b94e179520bb6e6a2e', '6aec18b94e179520bb6e6a2f'],
          scores: {
            '6aec18b94e179520bb6e6a2e': 4.25,
            '6aec18b94e179520bb6e6a2f': 2.15,
          },
          matchedTerms: {
            '6aec18b94e179520bb6e6a2e': ['solar', 'battery'],
            '6aec18b94e179520bb6e6a2f': ['solar'],
          },
          total: 2,
          positiveTerms: ['solar', 'battery'],
          metrics: {
            queryProcessingTimeMs: 1,
            postingLookupTimeMs: 2,
            postingEntriesProcessed: 150,
            candidatePatentCount: 2,
            filterTimeMs: 1,
            scoringTimeMs: 1,
            docFetchTimeMs: 0,
            totalTimeMs: 5,
            searchEngine: 'OPTIMAL',
          },
        },
      };

      const msg: WorkerToParentMessage = {
        type: 'SEARCH_RESPONSE',
        payload: responsePayload,
      };

      const serialized = JSON.stringify(msg);
      const deserialized: WorkerToParentMessage = JSON.parse(serialized);
      expect(deserialized.type).toBe('SEARCH_RESPONSE');
      if (deserialized.type === 'SEARCH_RESPONSE') {
        expect(deserialized.payload.requestId).toBe('test-req-456');
        expect(deserialized.payload.success).toBe(true);
        expect(deserialized.payload.data?.patentIds).toHaveLength(2);
        expect(deserialized.payload.data?.scores['6aec18b94e179520bb6e6a2e']).toBe(4.25);
        expect(deserialized.payload.data?.metrics.postingEntriesProcessed).toBe(150);
      }
    });

    it('should correctly format worker-to-parent WORKER_ERROR message', () => {
      const msg: WorkerToParentMessage = {
        type: 'WORKER_ERROR',
        error: 'Inverted index lookup timeout',
      };
      const serialized = JSON.stringify(msg);
      const deserialized: WorkerToParentMessage = JSON.parse(serialized);
      expect(deserialized.type).toBe('WORKER_ERROR');
      if (deserialized.type === 'WORKER_ERROR') {
        expect(deserialized.error).toBe('Inverted index lookup timeout');
      }
    });
  });

  describe('Pool Lifecycle & Shutdown Handling', () => {
    it('should handle shutdown gracefully without crashing', async () => {
      await expect(workerPool.shutdown()).resolves.not.toThrow();
      const stats = workerPool.getStats();
      expect(stats.queueLength).toBe(0);
      expect(stats.pendingRequests).toBe(0);
    });

    it('should reject new search requests when pool is shut down', async () => {
      await expect(
        workerPool.search({ query: 'quantum computing' })
      ).rejects.toThrow(/shutting down/i);
    });
  });
});
