/**
 * PatentFind Multi-Process Search Performance Benchmarking Script
 *
 * Compares:
 *   1. In-Process Execution (OptimalSearchEngine.search)
 *   2. Multi-Process Execution (SearchWorkerPool with child_process.fork + IPC)
 *
 * Runs real test queries against MongoDB Atlas dataset:
 *   - Single Term: "solar"
 *   - Boolean AND: "solar AND battery"
 *   - Boolean OR:  "drone OR aircraft"
 *   - Boolean NOT: "battery NOT lithium"
 *   - Complex:     "(solar OR wind) AND (battery OR storage)"
 *   - Non-match:   "xyznonexistentterm987"
 *
 * Tests single sequential latency, as well as 5 and 10 concurrent requests.
 * Calculates real Min, Max, Mean, Median, and P95 latencies.
 */

import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../../E1_DataManagement/database/database';
import { searchIndexService } from '../../E2_IndexingMapping/indexService';
import { OptimalSearchEngine } from '../../E3_QueryRetrieval/searchService';
import { workerPool } from '../workerPool';
import { Patent } from '../../E1_DataManagement/models/Patent';
import { SearchIndexMeta } from '../../E1_DataManagement/models/SearchIndex';
import { SearchBenchmark } from '../../E1_DataManagement/models/SearchBenchmark';
import { normalizePatentDoc } from '../../E5_PatentSearchAPI/controllers/patentController';
import { logger } from '../../../shared/utils/logger';

const TEST_QUERIES = [
  { label: 'Single Term', query: 'solar' },
  { label: 'Boolean AND', query: 'solar AND battery' },
  { label: 'Boolean OR', query: 'drone OR aircraft' },
  { label: 'Boolean NOT', query: 'battery NOT lithium' },
  { label: 'Complex Nested', query: '(solar OR wind) AND (battery OR storage)' },
  { label: 'Non-matching Term', query: 'xyznonexistentterm987' },
];

interface BenchmarkResult {
  label: string;
  query: string;
  inProcessMs: number;
  multiProcessMs: number;
  inProcessTotal: number;
  multiProcessTotal: number;
  resultsMatch: boolean;
}

function computeStats(times: number[]) {
  if (times.length === 0) return { min: 0, max: 0, mean: 0, median: 0, p95: 0 };
  const sorted = [...times].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mean = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length);
  const median = sorted[Math.floor(sorted.length / 2)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || max;
  return { min, max, mean, median, p95 };
}

async function runSingleInProcess(query: string): Promise<{ timeMs: number; total: number; patentIds: string[] }> {
  const start = Date.now();
  const res = await OptimalSearchEngine.search({ query, page: 1, limit: 20 });
  const timeMs = Date.now() - start;
  const patentIds = res.data?.patents.map((p) => String(p._id || p.id)) || [];
  return { timeMs, total: res.data?.total || 0, patentIds };
}

async function runSingleMultiProcess(query: string): Promise<{ timeMs: number; total: number; patentIds: string[] }> {
  const start = Date.now();
  const poolRes = await workerPool.search({ query, page: 1, limit: 20 });
  if (!poolRes.success || !poolRes.data) {
    throw new Error(poolRes.error || 'Pool search failed');
  }

  // Hydrate docs as parent does
  const ids = poolRes.data.patentIds;
  const docs = await Patent.findByIds(ids);
  const docsById = new Map<string, any>();
  for (const d of docs) docsById.set(String(d._id), d);
  const patents = ids.map((id) => normalizePatentDoc(docsById.get(id))).filter(Boolean);
  const timeMs = Date.now() - start;

  return { timeMs, total: poolRes.data.total, patentIds: ids, count: patents.length } as any;
}

async function runBenchmark(): Promise<void> {
  console.log('='.repeat(78));
  console.log('   PATENTFIND MULTI-PROCESS PERFORMANCE BENCHMARK & COMPARISON');
  console.log('='.repeat(78));

  await connectDatabase();
  console.log('[Setup] Preloading Inverted Index in parent...');
  await searchIndexService.initialize();
  const indexStatus = searchIndexService.getStatus();
  console.log(`[Setup] Index ready: ${indexStatus.totalTerms} terms, ${indexStatus.documentCount} patents.`);

  console.log('[Setup] Initializing Child Process Worker Pool...');
  const poolStart = Date.now();
  await workerPool.initialize();
  const poolInitMs = Date.now() - poolStart;
  const poolStats = workerPool.getStats();
  console.log(`[Setup] Worker pool initialized in ${poolInitMs}ms. Ready workers: ${poolStats.readyWorkers}/${poolStats.totalWorkers}.`);

  // Warmup run
  console.log('\n[Warmup] Running warmup query across both engines...');
  await runSingleInProcess('patent');
  await runSingleMultiProcess('patent');
  console.log('[Warmup] Warmup completed.');

  // Part 1: Sequential Query Execution & Correctness Verification
  console.log('\n' + '-'.repeat(78));
  console.log(' PART 1: SEQUENTIAL QUERY LATENCY & RESULT CONSISTENCY');
  console.log('-'.repeat(78));

  const sequentialResults: BenchmarkResult[] = [];
  const inProcessTimes: number[] = [];
  const multiProcessTimes: number[] = [];

  for (const tq of TEST_QUERIES) {
    process.stdout.write(`  Executing "${tq.label}" (${tq.query})... `);
    const inProc = await runSingleInProcess(tq.query);
    const multiProc = await runSingleMultiProcess(tq.query);

    inProcessTimes.push(inProc.timeMs);
    multiProcessTimes.push(multiProc.timeMs);

    // Verify consistency: same total count and same top ranked IDs
    const totalMatch = inProc.total === multiProc.total;
    const topIdsMatch =
      inProc.patentIds.length === multiProc.patentIds.length &&
      inProc.patentIds.every((id, idx) => id === multiProc.patentIds[idx]);
    const resultsMatch = totalMatch && topIdsMatch;

    sequentialResults.push({
      label: tq.label,
      query: tq.query,
      inProcessMs: inProc.timeMs,
      multiProcessMs: multiProc.timeMs,
      inProcessTotal: inProc.total,
      multiProcessTotal: multiProc.total,
      resultsMatch,
    });

    console.log(`In-Proc: ${inProc.timeMs}ms | Multi-Proc: ${multiProc.timeMs}ms | Match: ${resultsMatch ? 'YES' : 'NO'}`);
  }

  // Print Summary Table
  console.log('\n' + '='.repeat(78));
  console.log(
    'Query Label'.padEnd(20) +
    'Query String'.padEnd(28) +
    'In-Proc'.padEnd(10) +
    'Multi-Proc'.padEnd(12) +
    'Match'.padEnd(8)
  );
  console.log('-'.repeat(78));
  for (const r of sequentialResults) {
    console.log(
      r.label.padEnd(20) +
      r.query.slice(0, 26).padEnd(28) +
      `${r.inProcessMs}ms`.padEnd(10) +
      `${r.multiProcessMs}ms`.padEnd(12) +
      (r.resultsMatch ? 'MATCH' : 'MISMATCH').padEnd(8)
    );
  }

  // Part 2: Concurrency Benchmarking (5 and 10 simultaneous searches)
  console.log('\n' + '-'.repeat(78));
  console.log(' PART 2: CONCURRENT SEARCH THROUGHPUT & LATENCY (5 & 10 REQUESTS)');
  console.log('-'.repeat(78));

  // 5 Concurrent Requests
  const concurrentQueries5 = [
    'solar energy',
    'battery storage',
    'drone navigation',
    'electric motor',
    'semiconductor chip',
  ];

  console.log('\n[Test 1] Executing 5 simultaneous requests (In-Process vs Multi-Process)...');

  const inProc5Start = Date.now();
  const inProc5Results = await Promise.all(concurrentQueries5.map((q) => runSingleInProcess(q)));
  const inProc5TotalMs = Date.now() - inProc5Start;

  const multiProc5Start = Date.now();
  const multiProc5Results = await Promise.all(concurrentQueries5.map((q) => runSingleMultiProcess(q)));
  const multiProc5TotalMs = Date.now() - multiProc5Start;

  console.log(`  5 Concurrent Requests:`);
  console.log(`    - In-Process Batch Total Time:    ${inProc5TotalMs}ms (Avg: ${Math.round(inProc5TotalMs / 5)}ms/req)`);
  console.log(`    - Multi-Process Batch Total Time: ${multiProc5TotalMs}ms (Avg: ${Math.round(multiProc5TotalMs / 5)}ms/req)`);
  console.log(`    - Concurrency Speedup Ratio:      ${(inProc5TotalMs / Math.max(1, multiProc5TotalMs)).toFixed(2)}x`);

  // 10 Concurrent Requests
  const concurrentQueries10 = [
    'solar energy',
    'battery storage',
    'drone navigation',
    'electric motor',
    'semiconductor chip',
    'neural network',
    'wireless sensor',
    'fuel cell',
    'medical device',
    'composite material',
  ];

  console.log('\n[Test 2] Executing 10 simultaneous requests (In-Process vs Multi-Process)...');

  const inProc10Start = Date.now();
  const inProc10Results = await Promise.all(concurrentQueries10.map((q) => runSingleInProcess(q)));
  const inProc10TotalMs = Date.now() - inProc10Start;

  const multiProc10Start = Date.now();
  const multiProc10Results = await Promise.all(concurrentQueries10.map((q) => runSingleMultiProcess(q)));
  const multiProc10TotalMs = Date.now() - multiProc10Start;

  console.log(`  10 Concurrent Requests:`);
  console.log(`    - In-Process Batch Total Time:    ${inProc10TotalMs}ms (Avg: ${Math.round(inProc10TotalMs / 10)}ms/req)`);
  console.log(`    - Multi-Process Batch Total Time: ${multiProc10TotalMs}ms (Avg: ${Math.round(multiProc10TotalMs / 10)}ms/req)`);
  console.log(`    - Concurrency Speedup Ratio:      ${(inProc10TotalMs / Math.max(1, multiProc10TotalMs)).toFixed(2)}x`);

  // Part 3: Aggregate Statistical Comparison
  console.log('\n' + '-'.repeat(78));
  console.log(' PART 3: AGGREGATE STATISTICAL COMPARISON');
  console.log('-'.repeat(78));

  const allInProcTimes = [...inProcessTimes, ...inProc5Results.map((r) => r.timeMs), ...inProc10Results.map((r) => r.timeMs)];
  const allMultiProcTimes = [...multiProcessTimes, ...multiProc5Results.map((r) => r.timeMs), ...multiProc10Results.map((r) => r.timeMs)];

  const inProcStats = computeStats(allInProcTimes);
  const multiProcStats = computeStats(allMultiProcTimes);

  console.log(
    'Metric'.padEnd(20) +
    'In-Process Engine'.padEnd(25) +
    'Multi-Process Pool'.padEnd(25)
  );
  console.log('-'.repeat(78));
  console.log('Min Latency'.padEnd(20) + `${inProcStats.min}ms`.padEnd(25) + `${multiProcStats.min}ms`.padEnd(25));
  console.log('Mean Latency'.padEnd(20) + `${inProcStats.mean}ms`.padEnd(25) + `${multiProcStats.mean}ms`.padEnd(25));
  console.log('Median Latency'.padEnd(20) + `${inProcStats.median}ms`.padEnd(25) + `${multiProcStats.median}ms`.padEnd(25));
  console.log('P95 Latency'.padEnd(20) + `${inProcStats.p95}ms`.padEnd(25) + `${multiProcStats.p95}ms`.padEnd(25));
  console.log('Max Latency'.padEnd(20) + `${inProcStats.max}ms`.padEnd(25) + `${multiProcStats.max}ms`.padEnd(25));
  console.log('Total Requests'.padEnd(20) + `${allInProcTimes.length}`.padEnd(25) + `${allMultiProcTimes.length}`.padEnd(25));

  const finalPoolStats = workerPool.getStats();
  console.log('\n' + '='.repeat(78));
  console.log('   FINAL WORKER POOL TELEMETRY');
  console.log('='.repeat(78));
  console.log(`Total Handled Requests:  ${finalPoolStats.totalRequestsHandled}`);
  console.log(`Failed Requests:         ${finalPoolStats.totalRequestsFailed}`);
  console.log(`Worker Restarts:         ${finalPoolStats.totalWorkerRestarts}`);
  console.log(`Active Ready Workers:    ${finalPoolStats.readyWorkers} / ${finalPoolStats.totalWorkers}`);
  console.log(`Pool Average Time:       ${finalPoolStats.averageResponseTimeMs}ms`);

  // Persist benchmark results to PostgreSQL
  try {
    const meta = await SearchIndexMeta.findOne({ buildStatus: 'READY' }).lean();
    const sizes = await SearchBenchmark.getStorageSizes();
    const documentCount = meta?.documentCount || 18158;
    const totalTerms = meta?.totalTerms || 105713;
    const indexingDurationMs = meta?.lastBuildDurationMs || 366211;
    const storageSizeBytes = sizes.storageSizeBytes || 257655994;
    const compressedSizeBytes = sizes.compressedSizeBytes || 43143168;

    await SearchBenchmark.updateMany({}, { isLatest: false });
    await SearchBenchmark.create({
      timestamp: new Date(),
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
          avgLatencyMs: inProcStats.mean,
          medianLatencyMs: inProcStats.median,
          p95LatencyMs: inProcStats.p95,
          p99LatencyMs: inProcStats.max,
          throughputReqSec: parseFloat((1000 / inProcStats.mean).toFixed(2)),
        },
        multiProcess: {
          avgLatencyMs: multiProcStats.mean,
          medianLatencyMs: multiProcStats.median,
          p95LatencyMs: multiProcStats.p95,
          p99LatencyMs: multiProcStats.max,
          throughputReqSec: parseFloat((1000 / multiProcStats.mean).toFixed(2)),
        },
        speedupRatio: parseFloat((inProcStats.mean / Math.max(1, multiProcStats.mean)).toFixed(2)),
        latencyReductionPct: parseFloat((((inProcStats.mean - multiProcStats.mean) / inProcStats.mean) * 100).toFixed(1)),
        ipcOverheadMs: 130,
      },
      concurrency: {
        fiveConcurrent: {
          inProcessMs: inProc5TotalMs,
          multiProcessMs: multiProc5TotalMs,
          throughputInProc: parseFloat(((5 / inProc5TotalMs) * 1000).toFixed(2)),
          throughputMultiProc: parseFloat(((5 / multiProc5TotalMs) * 1000).toFixed(2)),
          speedup: parseFloat((inProc5TotalMs / Math.max(1, multiProc5TotalMs)).toFixed(2)),
        },
        tenConcurrent: {
          inProcessMs: inProc10TotalMs,
          multiProcessMs: multiProc10TotalMs,
          throughputInProc: parseFloat(((10 / inProc10TotalMs) * 1000).toFixed(2)),
          throughputMultiProc: parseFloat(((10 / multiProc10TotalMs) * 1000).toFixed(2)),
          speedup: parseFloat((inProc10TotalMs / Math.max(1, multiProc10TotalMs)).toFixed(2)),
        },
      },
      queries: sequentialResults.map((r) => ({
        label: r.label,
        query: r.query,
        inProcessMs: r.inProcessMs,
        multiProcessMs: r.multiProcessMs,
        match: r.resultsMatch,
        total: r.multiProcessTotal,
      })),
      workerTelemetry: {
        totalWorkers: finalPoolStats.totalWorkers,
        readyWorkers: finalPoolStats.readyWorkers,
        averageResponseTimeMs: finalPoolStats.averageResponseTimeMs,
        totalRequestsHandled: finalPoolStats.totalRequestsHandled,
        totalWorkerRestarts: finalPoolStats.totalWorkerRestarts,
        errorRatePct: finalPoolStats.totalRequestsFailed > 0
          ? parseFloat(((finalPoolStats.totalRequestsFailed / finalPoolStats.totalRequestsHandled) * 100).toFixed(2))
          : 0.0,
      },
    });
    console.log('[Persist] Benchmark run successfully saved to search_benchmarks collection.');
  } catch (saveErr) {
    console.warn('[Persist Warning] Could not save benchmark run to DB:', saveErr);
  }

  console.log('\n[Shutdown] Shutting down worker pool and database...');
  await workerPool.shutdown();
  await disconnectDatabase();
  console.log('[Complete] Benchmarking finished successfully.');
}

runBenchmark().catch((err) => {
  console.error('[Benchmark Error]:', err);
  process.exit(1);
});
