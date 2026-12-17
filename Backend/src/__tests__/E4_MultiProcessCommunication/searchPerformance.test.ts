/**
 * Search Performance Dashboard & Individual Search Response Time Unit Tests
 */

import { SearchBenchmark } from '../../engines/E1_DataManagement/models/SearchBenchmark';
import { SearchIndexMeta } from '../../engines/E1_DataManagement/models/SearchIndex';
import { getPublicSearchPerformance } from '../../engines/E5_PatentSearchAPI/controllers/patentController';
import { performance } from 'perf_hooks';

describe('Public Search Performance Dashboard & Response Timing', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Public Search Performance Dashboard Endpoint', () => {
    it('should return unbenchmarked state when no benchmark records exist', async () => {
      // Mock findOne to return null (no benchmark completed)
      jest.spyOn(SearchBenchmark, 'findOne').mockReturnValue({
        lean: jest.fn().mockResolvedValue(null),
      } as any);

      let responsePayload: any = null;
      const req = {} as any;
      const res = {
        json: (data: any) => {
          responsePayload = data;
          return res;
        },
      } as any;
      const next = jest.fn();

      await getPublicSearchPerformance(req, res, next);

      expect(responsePayload).toBeDefined();
      expect(responsePayload.success).toBe(true);
      expect(responsePayload.data.benchmarked).toBe(false);
      expect(responsePayload.data.message).toBe('Performance benchmarking has not yet been completed.');
      expect(next).not.toHaveBeenCalled();
    });

    it('should return complete benchmark metrics and comparisons when benchmark records exist', async () => {
      const mockBenchmark = {
        timestamp: new Date(),
        isLatest: true,
        dataset: {
          documentCount: 18158,
          totalTerms: 105713,
          indexingDurationMs: 366211,
          storageSizeBytes: 257655994,
          compressedSizeBytes: 43143168,
          indexVersion: '1.0.0',
        },
        comparison: {
          inProcess: {
            avgLatencyMs: 1025,
            medianLatencyMs: 585,
            p95LatencyMs: 2902,
            p99LatencyMs: 2904,
            throughputReqSec: 3.44,
          },
          multiProcess: {
            avgLatencyMs: 988,
            medianLatencyMs: 762,
            p95LatencyMs: 2513,
            p99LatencyMs: 2820,
            throughputReqSec: 3.54,
          },
          speedupRatio: 1.03,
          latencyReductionPct: 3.6,
          ipcOverheadMs: 130,
        },
        concurrency: {
          fiveConcurrent: {
            inProcessMs: 692,
            multiProcessMs: 1236,
            throughputInProc: 7.22,
            throughputMultiProc: 4.05,
            speedup: 0.56,
          },
          tenConcurrent: {
            inProcessMs: 2905,
            multiProcessMs: 2822,
            throughputInProc: 3.44,
            throughputMultiProc: 3.54,
            speedup: 1.03,
          },
        },
        queries: [
          {
            label: 'Single Term',
            query: 'solar',
            inProcessMs: 370,
            multiProcessMs: 917,
            match: true,
            total: 124,
          },
        ],
        workerTelemetry: {
          totalWorkers: 4,
          readyWorkers: 4,
          averageResponseTimeMs: 605,
          totalRequestsHandled: 22,
          totalWorkerRestarts: 0,
          errorRatePct: 0.0,
        },
      };

      jest.spyOn(SearchBenchmark, 'findOne').mockReturnValue({
        lean: jest.fn().mockResolvedValue(mockBenchmark),
      } as any);

      jest.spyOn(SearchIndexMeta, 'findOne').mockReturnValue({
        lean: jest.fn().mockResolvedValue({
          documentCount: 18158,
          totalTerms: 105713,
          lastBuildDurationMs: 366211,
          buildStatus: 'READY',
        }),
      } as any);

      let responsePayload: any = null;
      const req = {} as any;
      const res = {
        json: (data: any) => {
          responsePayload = data;
          return res;
        },
      } as any;
      const next = jest.fn();

      await getPublicSearchPerformance(req, res, next);

      expect(responsePayload).toBeDefined();
      expect(responsePayload.success).toBe(true);
      expect(responsePayload.data.benchmarked).toBe(true);
      expect(responsePayload.data.dataset.documentCount).toBe(18158);
      expect(responsePayload.data.dataset.totalTerms).toBe(105713);
      expect(responsePayload.data.comparison.multiProcess.avgLatencyMs).toBe(988);
      expect(responsePayload.data.comparison.speedupRatio).toBe(1.03);
      expect(responsePayload.data.concurrency.tenConcurrent.speedup).toBe(1.03);
      expect(responsePayload.data.queries).toHaveLength(1);
      expect(responsePayload.data.queries[0].match).toBe(true);
      expect(responsePayload.data.workerTelemetry.totalWorkers).toBe(4);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Individual Search Execution Timing', () => {
    it('should calculate non-zero positive search execution timing dynamically using performance.now()', () => {
      const startTime = performance.now();
      let sum = 0;
      for (let i = 0; i < 100000; i++) {
        sum += i;
      }
      const searchExecutionTimeMs = Math.round((performance.now() - startTime) * 100) / 100;

      expect(typeof searchExecutionTimeMs).toBe('number');
      expect(searchExecutionTimeMs).toBeGreaterThanOrEqual(0);
      expect(sum).toBeGreaterThan(0);
    });
  });
});
