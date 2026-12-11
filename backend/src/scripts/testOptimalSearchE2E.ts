import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import axios from 'axios';
import { Patent } from '../models/Patent';
import { User } from '../models/User';
import { SearchIndexMeta, InvertedIndexTerm } from '../models/SearchIndex';
import { searchIndexService } from '../search/indexService';
import { OptimalSearchEngine } from '../search/searchService';
import { generateAccessToken } from '../services/authService';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const API_BASE = 'http://localhost:5000/api';

async function runOptimalSearchE2E() {
  console.log('================================================================');
  console.log('⚡ PATENTFIND: OPTIMAL SEARCH SYSTEM END-TO-END VERIFICATION');
  console.log('================================================================\n');

  // Step 1: Connect to MongoDB
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) throw new Error('MONGODB_URI missing in .env');
  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB Atlas');

  // Step 2: Verify Persistent Inverted Index in Database
  const patentCount = await Patent.countDocuments();
  console.log(`📊 Total patents in database: ${patentCount}`);
  if (patentCount !== 18158) {
    console.warn(`⚠️ Warning: Expected 18,158 records, found ${patentCount}`);
  } else {
    console.log('✅ Integrity verified: Exactly 18,158 original records present');
  }

  const meta = await SearchIndexMeta.findOne({ buildStatus: 'READY' }).sort({ buildTimestamp: -1 }).lean();
  if (!meta) {
    throw new Error('No READY persistent search index found in search_index_metadata');
  }

  console.log(`✅ Persistent Index Verified in MongoDB:`);
  console.log(`   Version:         ${meta.indexVersion}`);
  console.log(`   Status:          ${meta.buildStatus}`);
  console.log(`   Indexed Docs:    ${meta.documentCount}`);
  console.log(`   Total Terms:     ${meta.totalTerms}`);
  console.log(`   Build Timestamp: ${meta.buildTimestamp.toISOString()}`);
  console.log(`   Universe Size:   ${meta.allPatentIds?.length || 0} patent IDs\n`);

  // Step 3: Initialize Search Index Service (simulate backend restart)
  console.log('🔄 Initializing in-memory dictionary from MongoDB persistent index (Restart simulation)...');
  await searchIndexService.initialize();
  const serviceStatus = searchIndexService.getStatus();
  if (!serviceStatus.isReady) {
    throw new Error('SearchIndexService failed to load persistent index from database.');
  }
  console.log(`✅ In-memory Term Dictionary loaded: ${serviceStatus.totalTerms} terms active.\n`);

  // Step 4: Run Direct Engine Search Tests
  console.log('------------------------------------------------------------');
  console.log('🔬 Testing Direct OptimalSearchEngine Operations');
  console.log('------------------------------------------------------------\n');

  // Test 1: Single Term with TF-IDF Ranking
  console.log('🧪 Test 1: Single Term Search ("solar")');
  const t1 = await OptimalSearchEngine.search({ query: 'solar', limit: 5 });
  console.log(`   Total matches: ${t1.data?.total}`);
  console.log(`   Top score: ${t1.data?.patents[0]?.score}`);
  console.log(`   Top title: "${t1.data?.patents[0]?.title?.substring(0, 70)}..."`);
  console.log(`   Matched terms: ${JSON.stringify(t1.data?.patents[0]?.matchedTerms)}`);
  console.log(`   Metrics: totalTime=${t1.data?.metrics.totalTimeMs}ms, lookup=${t1.data?.metrics.postingLookupTimeMs}ms, scoring=${t1.data?.metrics.scoringTimeMs}ms`);
  if (!t1.success || (t1.data?.total || 0) === 0 || !t1.data?.patents[0]?.score) {
    throw new Error('Test 1 failed');
  }
  console.log('✅ Test 1 PASSED\n');

  // Test 2: Multi-term AND with Doc Frequency Optimization
  console.log('🧪 Test 2: Multi-term AND ("solar AND battery")');
  const t2 = await OptimalSearchEngine.search({ query: 'solar AND battery', limit: 5 });
  console.log(`   Total matches: ${t2.data?.total}`);
  console.log(`   Top score: ${t2.data?.patents[0]?.score}`);
  console.log(`   Top title: "${t2.data?.patents[0]?.title?.substring(0, 70)}..."`);
  console.log(`   Metrics: totalTime=${t2.data?.metrics.totalTimeMs}ms, candidates=${t2.data?.metrics.candidatePatentCount}`);
  if (!t2.success || (t2.data?.total || 0) === 0) {
    throw new Error('Test 2 failed');
  }
  console.log('✅ Test 2 PASSED\n');

  // Test 3: Boolean OR Search ("solar OR wind")
  console.log('🧪 Test 3: Boolean OR Search ("solar OR wind")');
  const t3 = await OptimalSearchEngine.search({ query: 'solar OR wind', limit: 5 });
  console.log(`   Total matches: ${t3.data?.total}`);
  console.log(`   Top title: "${t3.data?.patents[0]?.title?.substring(0, 70)}..."`);
  if (!t3.success || (t3.data?.total || 0) <= (t1.data?.total || 0)) {
    throw new Error('Test 3 failed: OR should have >= single term count');
  }
  console.log('✅ Test 3 PASSED\n');

  // Test 4: Boolean Difference ("battery NOT lithium")
  console.log('🧪 Test 4: Boolean Difference ("battery NOT lithium")');
  const t4 = await OptimalSearchEngine.search({ query: 'battery NOT lithium', limit: 5 });
  console.log(`   Total matches: ${t4.data?.total}`);
  console.log(`   Top title: "${t4.data?.patents[0]?.title?.substring(0, 70)}..."`);
  // Verify none of the top 5 patents have "lithium" in their title or abstract
  for (const p of t4.data?.patents || []) {
    const text = `${p.title} ${p.abstract}`.toLowerCase();
    if (text.includes('lithium')) {
      throw new Error(`Patent ${p.displayKey} contains excluded term "lithium"`);
    }
  }
  console.log('   Verified: Excluded term "lithium" absent from candidate results.');
  console.log('✅ Test 4 PASSED\n');

  // Test 5: Nested Grouping ("(solar OR wind) AND battery")
  console.log('🧪 Test 5: Nested Grouping ("(solar OR wind) AND battery")');
  const t5 = await OptimalSearchEngine.search({ query: '(solar OR wind) AND battery', limit: 5 });
  console.log(`   Total matches: ${t5.data?.total}`);
  console.log(`   Top title: "${t5.data?.patents[0]?.title?.substring(0, 70)}..."`);
  if (!t5.success || (t5.data?.total || 0) === 0) {
    throw new Error('Test 5 failed');
  }
  console.log('✅ Test 5 PASSED\n');

  // Test 6: Search with Filters (jurisdiction: "IN")
  console.log('🧪 Test 6: Optimal Search with Metadata Filters (jurisdiction: "IN")');
  const t6 = await OptimalSearchEngine.search({ query: 'solar', jurisdiction: 'IN', limit: 5 });
  console.log(`   Total matches with jurisdiction=IN: ${t6.data?.total}`);
  for (const p of t6.data?.patents || []) {
    if (p.jurisdiction !== 'IN') {
      throw new Error(`Expected jurisdiction IN, got ${p.jurisdiction}`);
    }
  }
  console.log('   Verified: All returned records strictly have jurisdiction="IN".');
  console.log('✅ Test 6 PASSED\n');

  // Test 7: Pagination Verification
  console.log('🧪 Test 7: Pagination Verification (page 1 vs page 2)');
  const page1 = await OptimalSearchEngine.search({ query: 'solar', page: 1, limit: 3 });
  const page2 = await OptimalSearchEngine.search({ query: 'solar', page: 2, limit: 3 });
  const id1 = page1.data?.patents.map((p) => p._id);
  const id2 = page2.data?.patents.map((p) => p._id);
  console.log(`   Page 1 IDs: ${JSON.stringify(id1)}`);
  console.log(`   Page 2 IDs: ${JSON.stringify(id2)}`);
  // Ensure disjoint pages
  const overlap = id1?.filter((id) => id2?.includes(id));
  if (overlap && overlap.length > 0) {
    throw new Error('Page 1 and Page 2 should not have overlapping patent IDs');
  }
  console.log('   Verified: Distinct non-overlapping pagination slices.');
  console.log('✅ Test 7 PASSED\n');

  // Test 8: Invalid Query Graceful Validation
  console.log('🧪 Test 8: Invalid Query Syntax Handling ("(solar AND")');
  const t8 = await OptimalSearchEngine.search({ query: '(solar AND' });
  console.log(`   Success: ${t8.success}, Message: "${t8.message}"`);
  if (t8.success !== false || !t8.message) {
    throw new Error('Test 8 failed: Invalid syntax should return success: false with message');
  }
  console.log('✅ Test 8 PASSED\n');

  // Step 5: Test Authenticated HTTP API Endpoints
  console.log('------------------------------------------------------------');
  console.log('🌐 Testing Authenticated HTTP API Endpoints');
  console.log('------------------------------------------------------------\n');

  // Get tokens for test users by role
  const studentUser = await User.findOne({ role: 'STUDENT' });
  const researcherUser = await User.findOne({ role: 'RESEARCHER' });
  const attorneyUser = await User.findOne({ role: 'ATTORNEY' });
  const adminUser = await User.findOne({ role: 'ADMIN' });

  if (!studentUser || !researcherUser || !attorneyUser || !adminUser) {
    throw new Error('Test users missing for one of the roles.');
  }

  const studentToken = generateAccessToken({
    userId: studentUser._id.toString(),
    role: studentUser.role,
    email: studentUser.normalizedEmail,
  });

  const researcherToken = generateAccessToken({
    userId: researcherUser._id.toString(),
    role: researcherUser.role,
    email: researcherUser.normalizedEmail,
  });

  const attorneyToken = generateAccessToken({
    userId: attorneyUser._id.toString(),
    role: attorneyUser.role,
    email: attorneyUser.normalizedEmail,
  });

  const adminToken = generateAccessToken({
    userId: adminUser._id.toString(),
    role: adminUser.role,
    email: adminUser.normalizedEmail,
  });

  // Test HTTP endpoint as Student
  console.log('🧪 HTTP Test 1: Student calls GET /api/patents/optimal?q=solar');
  const resStudent = await axios.get(`${API_BASE}/patents/optimal`, {
    params: { q: 'solar', limit: 5 },
    headers: { Cookie: `accessToken=${studentToken}` },
  });
  console.log(`   HTTP Status: ${resStudent.status}`);
  console.log(`   Patents returned: ${resStudent.data?.data?.patents?.length}, total: ${resStudent.data?.data?.total}`);
  console.log(`   Engine: ${resStudent.data?.data?.metrics?.searchEngine}`);
  if (resStudent.status !== 200 || resStudent.data?.data?.metrics?.searchEngine !== 'OPTIMAL') {
    throw new Error('Student HTTP optimal search failed');
  }
  console.log('✅ HTTP Test 1 PASSED\n');

  // Test HTTP endpoint as Researcher with Boolean
  console.log('🧪 HTTP Test 2: Researcher calls GET /api/patents/optimal?q=solar+AND+battery');
  const resResearcher = await axios.get(`${API_BASE}/patents/optimal`, {
    params: { q: 'solar AND battery', limit: 5 },
    headers: { Cookie: `accessToken=${researcherToken}` },
  });
  console.log(`   HTTP Status: ${resResearcher.status}`);
  console.log(`   Patents returned: ${resResearcher.data?.data?.patents?.length}, total: ${resResearcher.data?.data?.total}`);
  if (resResearcher.status !== 200 || resResearcher.data?.data?.total === 0) {
    throw new Error('Researcher HTTP optimal search failed');
  }
  console.log('✅ HTTP Test 2 PASSED\n');

  // Test HTTP endpoint as Attorney with filters
  console.log('🧪 HTTP Test 3: Attorney calls GET /api/patents/optimal?q=battery&jurisdiction=IN');
  const resAttorney = await axios.get(`${API_BASE}/patents/optimal`, {
    params: { q: 'battery', jurisdiction: 'IN', limit: 5 },
    headers: { Cookie: `accessToken=${attorneyToken}` },
  });
  console.log(`   HTTP Status: ${resAttorney.status}`);
  console.log(`   Patents returned: ${resAttorney.data?.data?.patents?.length}, total: ${resAttorney.data?.data?.total}`);
  if (resAttorney.status !== 200 || resAttorney.data?.data?.total === 0) {
    throw new Error('Attorney HTTP optimal search failed');
  }
  console.log('✅ HTTP Test 3 PASSED\n');

  // Test Admin search-index status endpoint
  console.log('🧪 HTTP Test 4: Admin calls GET /api/admin/search-index/status');
  const resIndexStatus = await axios.get(`${API_BASE}/admin/search-index/status`, {
    headers: { Cookie: `accessToken=${adminToken}` },
  });
  console.log(`   HTTP Status: ${resIndexStatus.status}`);
  console.log(`   Index Status: isReady=${resIndexStatus.data?.data?.isReady}, totalTerms=${resIndexStatus.data?.data?.totalTerms}`);
  if (resIndexStatus.status !== 200 || !resIndexStatus.data?.data?.isReady) {
    throw new Error('Admin search index status failed');
  }
  console.log('✅ HTTP Test 4 PASSED\n');

  // Test Non-admin blocked from index status
  console.log('🧪 HTTP Test 5: Student blocked from GET /api/admin/search-index/status');
  try {
    await axios.get(`${API_BASE}/admin/search-index/status`, {
      headers: { Cookie: `accessToken=${studentToken}` },
    });
    throw new Error('Student should have received 403 Forbidden');
  } catch (err: any) {
    if (err.response?.status === 403) {
      console.log('   Correctly received HTTP 403 Forbidden.');
      console.log('✅ HTTP Test 5 PASSED\n');
    } else {
      throw err;
    }
  }

  console.log('================================================================');
  console.log('🎉 ALL OPTIMAL PATENT SEARCH VERIFICATION TESTS PASSED (13/13)');
  console.log('================================================================');

  await mongoose.disconnect();
}

runOptimalSearchE2E().catch((err) => {
  console.error('Fatal E2E test error:', err);
  process.exit(1);
});
