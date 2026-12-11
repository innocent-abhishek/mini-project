import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import axios from 'axios';
import { normalizePatentDoc } from '../controllers/patentController';

const API_BASE = 'http://localhost:5000/api';
let adminCookie = '';

async function runTests() {
  console.log('====================================================');
  console.log('PATENTFIND DATA INTEGRITY & AUDIT VERIFICATION SUITE');
  console.log('====================================================\n');

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI missing');
  await mongoose.connect(uri);
  const db = mongoose.connection.db!;
  const patentsCol = db.collection('patents');

  // Step 0: Login as Admin to get auth cookie
  console.log('--- Step 0: Authenticating as Admin ---');
  const loginRes = await axios.post(
    `${API_BASE}/auth/login`,
    {
      email: process.env.ADMIN_EMAIL || 'admin123@gmail.com',
      password: process.env.ADMIN_PASSWORD || 'Admin321_123',
    },
    { withCredentials: true }
  );
  adminCookie = loginRes.headers['set-cookie']?.join('; ') || '';
  console.log('Admin login status:', loginRes.status, 'Cookie acquired.\n');

  const authHeaders = {
    Cookie: adminCookie,
  };

  // Step 1: Verify Dashboard Stats & Top Jurisdictions
  console.log('--- Step 1: Testing Dashboard Stats & Top Jurisdictions ---');
  const statsRes = await axios.get(`${API_BASE}/admin/patents/stats`, { headers: authHeaders });
  console.log('HTTP Status:', statsRes.status);
  const stats = statsRes.data.data;
  console.log('Total Patents in Stats API:', stats.totalPatents);
  console.log('Recently Added (30 days):', stats.recentlyAdded);
  console.log('Full-text Available Count:', stats.hasFullTextCount);
  console.log('Database Connection State:', stats.dbStatus.state);
  console.log('Top Jurisdictions from API:');
  console.log(JSON.stringify(stats.topJurisdictions, null, 2));

  // Assert Top Jurisdictions are valid 2-4 letter codes with NO dirty semicolon strings
  for (const j of stats.topJurisdictions) {
    if (!/^[A-Za-z]{2,4}$/.test(j._id)) {
      throw new Error(`FAIL: Invalid jurisdiction code found in Top Jurisdictions: "${j._id}"`);
    }
    if (j._id.includes(';') || /\d/.test(j._id)) {
      throw new Error(`FAIL: Semicolons or digits found in Top Jurisdictions: "${j._id}"`);
    }
  }
  console.log('PASS: All Top Jurisdictions are clean valid country/regional codes!');

  // Check counts match database directly
  const dbTopJ = await patentsCol.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $project: { j: { $trim: { input: { $ifNull: ['$jurisdiction', '$Jurisdiction'] } } } } },
    { $match: { j: { $type: 'string', $regex: /^[A-Za-z]{2,4}$/ } } },
    { $group: { _id: { $toUpper: '$j' }, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 5 }
  ]).toArray();

  const dbTopJMap = new Map(dbTopJ.map((d: any) => [d._id, d.count]));
  for (const j of stats.topJurisdictions) {
    if (!dbTopJMap.has(j._id)) {
      throw new Error(`FAIL: Unexpected jurisdiction ${j._id} in API response`);
    }
    if (dbTopJMap.get(j._id) !== j.count) {
      throw new Error(`FAIL: Count mismatch for ${j._id}: API=${j.count}, DB=${dbTopJMap.get(j._id)}`);
    }
  }
  console.log('PASS: Top Jurisdictions match direct MongoDB aggregation perfectly!\n');

  // Step 2: Testing Filter Options
  console.log('--- Step 2: Testing Filter Options Endpoint ---');
  const filterRes = await axios.get(`${API_BASE}/admin/patents/filter-options`, { headers: authHeaders });
  const filterOptions = filterRes.data.data;
  console.log('Clean Jurisdictions in Filter Options:', filterOptions.jurisdictions);
  console.log('Clean Legal Statuses:', filterOptions.legalStatuses);

  for (const j of filterOptions.jurisdictions) {
    if (!/^[A-Za-z]{2,4}$/.test(j)) {
      throw new Error(`FAIL: Dirty jurisdiction found in filter options: "${j}"`);
    }
  }
  for (const s of filterOptions.legalStatuses) {
    if (!/^[A-Za-z\s_-]{2,20}$/.test(s)) {
      throw new Error(`FAIL: Dirty legal status found in filter options: "${s}"`);
    }
  }
  console.log('PASS: All filter options are clean!\n');

  // Step 3: Abstract Display & Normalization Across Dataset
  console.log('--- Step 3: Abstract Display Across the Entire Dataset ---');
  // Check random sample of 25 active documents with Abstract from Atlas
  const sampleWithAbstract = await patentsCol.find({
    isDeleted: { $ne: true },
    Abstract: { $type: 'string', $regex: /\S/ }
  }).limit(25).toArray();

  let matchedAbstracts = 0;
  for (const doc of sampleWithAbstract) {
    const normalized = normalizePatentDoc(doc);
    if (!normalized.abstract || normalized.abstract.length === 0) {
      throw new Error(`FAIL: Document ${doc._id} failed to normalize abstract!`);
    }
    if (normalized.abstract !== doc.Abstract.trim()) {
      throw new Error(`FAIL: Document ${doc._id} abstract text altered!`);
    }
    matchedAbstracts++;
  }
  console.log(`PASS: ${matchedAbstracts}/25 sampled records normalized Abstract exactly without loss of text!`);

  // Verify API endpoint returns abstract for an actual patent
  const testDoc = sampleWithAbstract[0];
  const detailRes = await axios.get(`${API_BASE}/admin/patents/${testDoc._id}`, { headers: authHeaders });
  const detailData = detailRes.data.data;
  if (!detailData.abstract || detailData.abstract.length === 0) {
    throw new Error(`FAIL: Detail API for ${testDoc._id} did not return abstract!`);
  }
  console.log(`Detail API verified for patent: "${detailData.title.slice(0, 50)}..."`);
  console.log(`Abstract preview (length ${detailData.abstract.length}): "${detailData.abstract.slice(0, 100)}..."`);
  console.log('PASS: Detail API returns genuine stored abstract!\n');

  // Verify genuinely missing abstracts (144 records in database)
  const sampleWithoutAbstract = await patentsCol.find({
    isDeleted: { $ne: true },
    Abstract: { $exists: false },
    abstract: { $exists: false }
  }).limit(5).toArray();

  console.log(`Auditing records genuinely without abstract (sample of ${sampleWithoutAbstract.length}):`);
  for (const doc of sampleWithoutAbstract) {
    const normalized = normalizePatentDoc(doc);
    if (normalized.abstract !== '') {
      throw new Error(`FAIL: Missing abstract was incorrectly populated for ${doc._id}`);
    }
  }
  console.log('PASS: Records without abstract return empty string, triggering fallback in UI!\n');

  // Step 4: URL & Original Patent Link Tests
  console.log('--- Step 4: URL & Original Patent Link Tests ---');
  // Record 1: Lens URL
  const lensDoc = await patentsCol.findOne({
    isDeleted: { $ne: true },
    URL: { $regex: /^https:\/\/lens\.org\// }
  });
  if (lensDoc) {
    const norm = normalizePatentDoc(lensDoc);
    console.log('Lens Doc Normalized URL:', norm.originalPatentUrl);
    if (!norm.originalPatentUrl.startsWith('https://lens.org/')) {
      throw new Error('FAIL: Lens URL was not preserved');
    }
  }

  // Record 2: Google Patents WO URL
  const googleWoDoc = await patentsCol.findOne({
    isDeleted: { $ne: true },
    originalPatentUrl: { $regex: /patents\.google\.com.*WO/ }
  });
  if (googleWoDoc) {
    const norm = normalizePatentDoc(googleWoDoc);
    console.log('Google WO Normalized URL:', norm.originalPatentUrl);
    if (!norm.originalPatentUrl.includes('patents.google.com')) {
      throw new Error('FAIL: Google WO URL was not preserved');
    }
  }

  // Record 3: Doc without URL
  const noUrlDoc = await patentsCol.findOne({
    isDeleted: { $ne: true },
    URL: { $exists: false },
    originalPatentUrl: { $exists: false },
    'Lens ID': { $exists: false },
    lensId: { $exists: false }
  });
  if (noUrlDoc) {
    const norm = normalizePatentDoc(noUrlDoc);
    console.log('No-URL Doc Normalized URL:', `"${norm.originalPatentUrl}"`);
    if (norm.originalPatentUrl !== '') {
      throw new Error('FAIL: Document without URL should have empty originalPatentUrl');
    }
  }
  console.log('PASS: URL normalization and gating verified across all document types!\n');

  console.log('====================================================');
  console.log('ALL INTEGRITY AUDIT TESTS PASSED SUCCESSFULLY!');
  console.log('====================================================');

  await mongoose.disconnect();
}

runTests().catch((err) => {
  console.error('TEST SUITE ERROR:', err);
  process.exit(1);
});
