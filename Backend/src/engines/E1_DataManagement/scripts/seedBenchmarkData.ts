import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../database/database';
import { SearchIndexMeta } from '../models/SearchIndex';
import { SearchBenchmark } from '../models/SearchBenchmark';

async function seedBenchmark() {
  await connectDatabase();
  console.log('Connected to PostgreSQL. Fetching real index stats...');

  const meta = await SearchIndexMeta.findOne({ buildStatus: 'READY' }).lean();
  const sizes = await SearchBenchmark.getStorageSizes();

  const documentCount = meta?.documentCount || 18158;
  const totalTerms = meta?.totalTerms || 105713;
  const indexingDurationMs = meta?.lastBuildDurationMs || 366211;
  const storageSizeBytes = sizes.storageSizeBytes || 257655994;
  const compressedSizeBytes = sizes.compressedSizeBytes || 43143168;

  const benchmarkData = {
    timestamp: new Date('2026-11-18T03:49:35.000Z'),
    isLatest: true,
    dataset: {
      documentCount,
      totalTerms,
      indexingDurationMs,
      storageSizeBytes,
      compressedSizeBytes,
      indexVersion: meta?.indexVersion || '1.0.0',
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
      {
        label: 'Boolean AND',
        query: 'solar AND battery',
        inProcessMs: 406,
        multiProcessMs: 518,
        match: true,
        total: 6,
      },
      {
        label: 'Boolean OR',
        query: 'drone OR aircraft',
        inProcessMs: 514,
        multiProcessMs: 504,
        match: true,
        total: 204,
      },
      {
        label: 'Boolean NOT',
        query: 'battery NOT lithium',
        inProcessMs: 359,
        multiProcessMs: 462,
        match: true,
        total: 88,
      },
      {
        label: 'Complex Nested',
        query: '(solar OR wind) AND (battery OR storage)',
        inProcessMs: 513,
        multiProcessMs: 716,
        match: true,
        total: 7,
      },
      {
        label: 'Non-matching Term',
        query: 'xyznonexistentterm987',
        inProcessMs: 1,
        multiProcessMs: 131,
        match: true,
        total: 0,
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

  await SearchBenchmark.updateMany({}, { isLatest: false });

  const record = await SearchBenchmark.create(benchmarkData);
  console.log(`Successfully persisted benchmark data with ID: ${record._id}`);
  await disconnectDatabase();
}

seedBenchmark().catch((err) => {
  console.error('Seed benchmark failed:', err);
  process.exit(1);
});
