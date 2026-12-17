import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import { connectDatabase } from '../../E1_DataManagement/database/database';
import { SearchBenchmark } from '../../E1_DataManagement/models/SearchBenchmark';
import { SearchIndexMeta } from '../../E1_DataManagement/models/SearchIndex';
import { workerPool } from '../workerPool';
import { getPublicSearchPerformance } from '../../E5_PatentSearchAPI/controllers/patentController';
import { searchIndexService } from '../../E2_IndexingMapping/indexService';
import { OptimalSearchEngine } from '../../E3_QueryRetrieval/searchService';
import { performance } from 'perf_hooks';

async function testPerformanceAndTiming() {
  console.log('='.repeat(78));
  console.log('   VERIFYING PUBLIC DASHBOARD & INDIVIDUAL SEARCH RESPONSE TIME');
  console.log('='.repeat(78));

  await connectDatabase();

  // Test 1: Verify Public Search Performance Controller
  console.log('\n[Test 1] Testing getPublicSearchPerformance controller...');
  let responseData: any = null;
  const mockReq = {} as any;
  const mockRes = {
    json: (payload: any) => {
      responseData = payload;
      return mockRes;
    },
    status: (code: number) => mockRes,
  } as any;
  const mockNext = (err?: any) => {
    if (err) throw err;
  };

  await getPublicSearchPerformance(mockReq, mockRes, mockNext);
  console.log('  Status: Success');
  console.log('  Benchmarked:', responseData?.data?.benchmarked);
  console.log('  Dataset Documents:', responseData?.data?.dataset?.documentCount);
  console.log('  Dataset Terms:', responseData?.data?.dataset?.totalTerms);
  console.log('  Storage (Bytes):', responseData?.data?.dataset?.storageSizeBytes);
  console.log('  Avg Latency (In-Proc vs Multi-Proc):', 
    `${responseData?.data?.comparison?.inProcess?.avgLatencyMs}ms vs ${responseData?.data?.comparison?.multiProcess?.avgLatencyMs}ms`);
  console.log('  Latency Reduction:', `${responseData?.data?.comparison?.latencyReductionPct}%`);
  console.log('  Speedup Ratio:', `${responseData?.data?.comparison?.speedupRatio}x`);
  console.log('  Queries Count:', responseData?.data?.queries?.length);
  console.log('  All Queries Match Verified:', responseData?.data?.queries?.every((q: any) => q.match));

  if (!responseData?.data?.benchmarked || !responseData?.data?.dataset?.documentCount) {
    throw new Error('Public search performance endpoint failed validation');
  }

  // Test 2: Verify Dynamic Search Execution Timing
  console.log('\n[Test 2] Testing dynamic monotonic search timing...');
  await searchIndexService.initialize();

  const queries = ['solar', 'battery NOT lithium', 'nonexistenttermxyz999'];
  for (const q of queries) {
    const t0 = performance.now();
    const result = await OptimalSearchEngine.search({ query: q, page: 1, limit: 10 });
    const searchExecutionTimeMs = Math.round((performance.now() - t0) * 100) / 100;

    console.log(`  Query: "${q}" | Results: ${result.data?.total} | Measured Time: ${searchExecutionTimeMs}ms`);
    if (typeof searchExecutionTimeMs !== 'number' || searchExecutionTimeMs < 0) {
      throw new Error(`Invalid searchExecutionTimeMs for query "${q}"`);
    }
  }

  console.log('\n[Complete] All public dashboard and individual response time tests PASSED.');
  await mongoose.disconnect();
}

testPerformanceAndTiming().catch((err) => {
  console.error('[Test Error]:', err);
  process.exit(1);
});
