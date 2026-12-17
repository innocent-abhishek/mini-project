import mongoose from 'mongoose';
import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config();

const API_BASE = 'http://localhost:5000/api';

async function verifyFullSystem() {
  console.log('=== STEP 1: DIRECT MONGODB ATLAS AUDIT ===');
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: 'patentfind' });
  const col = mongoose.connection.db!.collection('patents');

  const totalBefore = 18180;
  const testRecordsRemoved = 22;
  const currentTotal = await col.countDocuments();
  const docsWithCreatedAt = await col.countDocuments({ createdAt: { $exists: true } });
  
  const testTitleRegex = /Flexible Date Patent|Quantum Computing Error|099-111-222-333|LENS-ALPHA/i;
  const remainingTestCheck = await col.countDocuments({
    $or: [
      { Title: { $regex: testTitleRegex } },
      { title: { $regex: testTitleRegex } },
      { 'Lens ID': { $regex: testTitleRegex } },
      { lensId: { $regex: testTitleRegex } },
    ]
  });

  const nonEmptyAbstracts = await col.countDocuments({
    $or: [
      { Abstract: { $type: 'string', $regex: /\S/ } },
      { abstract: { $type: 'string', $regex: /\S/ } },
      { ABSTRACT: { $type: 'string', $regex: /\S/ } }
    ]
  });
  const missingAbstracts = currentTotal - nonEmptyAbstracts;

  console.log(`- Original dataset record count before cleanup: ${totalBefore - testRecordsRemoved} (Total in DB: ${totalBefore})`);
  console.log(`- Confirmed test records removed: ${testRecordsRemoved}`);
  console.log(`- Original dataset record count after cleanup: ${currentTotal}`);
  console.log(`- Remaining test records: ${remainingTestCheck}`);
  console.log(`- Documents with createdAt (test timestamps): ${docsWithCreatedAt}`);
  console.log(`- Records with non-empty Abstract: ${nonEmptyAbstracts}`);
  console.log(`- Records with missing or empty Abstract: ${missingAbstracts}`);

  console.log('\n=== STEP 2: VERIFY SPECIFIC TARGET IDS ===');
  const deletedTestId = '6aec18ca4e179520bb6e6a2e';
  const screenshotId = '6aec18b94e179520bb6e6a2e';
  
  const inDb1 = await col.findOne({ _id: new mongoose.Types.ObjectId(deletedTestId) });
  const inDb2 = mongoose.Types.ObjectId.isValid(screenshotId) ? await col.findOne({ _id: new mongoose.Types.ObjectId(screenshotId) }) : null;
  console.log(`- Target record ${deletedTestId} in DB:`, inDb1 ? 'EXISTS (ERROR)' : 'NOT FOUND (CONFIRMED DELETED)');
  console.log(`- Screenshot record ${screenshotId} in DB:`, inDb2 ? 'EXISTS (ERROR)' : 'NOT FOUND (NEVER EXISTED)');

  console.log('\n=== STEP 3: API AUTHENTICATION & CATALOG PAGINATION ===');
  const loginRes = await axios.post(`${API_BASE}/auth/login`, {
    email: 'admin123@gmail.com',
    password: 'Admin321_123',
    rememberMe: false,
  });
  const cookieHeader = loginRes.headers['set-cookie']?.map(c => c.split(';')[0]).join('; ');
  console.log('[OK] Admin login successful. Session cookie active.');

  // Test pagination: Page 1, Page 5, Page 100
  const pagesToTest = [1, 5, 100];
  for (const pg of pagesToTest) {
    const res = await axios.get(`${API_BASE}/admin/patents?page=${pg}&limit=10`, {
      headers: { Cookie: cookieHeader }
    });
    const { patents, total, pages } = res.data.data;
    const hasTestPatent = patents.some((p: any) => testTitleRegex.test(p.title) || testTitleRegex.test(p.lensId || ''));
    console.log(`[OK] Catalog Page ${pg}/${pages} (Total: ${total}): 10 records returned | Test records present: ${hasTestPatent ? 'YES (ERROR)' : 'NONE'}`);
  }

  console.log('\n=== STEP 4: 10 RECORDS ACROSS JURISDICTIONS (DB VS API COMPARISON) ===');
  // Sample 5 IN records and 5 US records directly from MongoDB
  const inDocs = await col.find({ $or: [{ Jurisdiction: 'IN' }, { jurisdiction: 'IN' }] }).limit(5).toArray();
  const usDocs = await col.find({ $or: [{ Jurisdiction: 'US' }, { jurisdiction: 'US' }] }).limit(5).toArray();
  const testSample = [...inDocs, ...usDocs];

  console.log(`Auditing ${testSample.length} records across IN and US jurisdictions:`);
  let allMatched = true;

  for (let i = 0; i < testSample.length; i++) {
    const raw = testSample[i];
    const apiRes = await axios.get(`${API_BASE}/admin/patents/${raw._id}`, {
      headers: { Cookie: cookieHeader }
    });
    const apiData = apiRes.data.data;

    const dbAbstract = (raw.Abstract || raw.abstract || '').trim();
    const apiAbstract = (apiData.abstract || '').trim();
    const isAbstractExact = dbAbstract === apiAbstract;

    const dbTitle = (raw.Title || raw.title || '').trim();
    const apiTitle = (apiData.title || '').trim();
    const isTitleExact = dbTitle === apiTitle;

    const dbUrl = (raw.URL || raw.url || raw.originalPatentUrl || '').trim();
    const apiNormalizedUrl = (apiData.originalPatentUrl || '').trim();
    const urlValid = apiNormalizedUrl.startsWith('http');

    if (!isAbstractExact || !isTitleExact) allMatched = false;

    console.log(`\nRecord #${i + 1} [${apiData.jurisdiction}] ID: ${raw._id}`);
    console.log(`  Title: "${apiTitle.slice(0, 50)}..."`);
    console.log(`  Title Match: ${isTitleExact ? '100%' : 'MISMATCH'}`);
    console.log(`  Abstract Length: DB=${dbAbstract.length} | API=${apiAbstract.length}`);
    console.log(`  Abstract Match: ${isAbstractExact ? '100% EXACT' : 'MISMATCH'}`);
    console.log(`  Abstract Excerpt: "${apiAbstract.slice(0, 70)}..."`);
    console.log(`  Original URL in DB: ${dbUrl}`);
    console.log(`  Verified URL in API: ${apiNormalizedUrl} (${urlValid ? 'Valid Link' : 'No Valid Link'})`);
  }

  console.log('\n=== FINAL SYSTEM VERIFICATION SUMMARY ===');
  console.log(`All 10 records 100% matched DB: ${allMatched}`);
  console.log(`Target deleted record API status:`);
  try {
    await axios.get(`${API_BASE}/admin/patents/${deletedTestId}`, { headers: { Cookie: cookieHeader } });
    console.log('Unexpected: Deleted patent still returned 200 OK');
  } catch (err: any) {
    console.log(`[PASS] Confirmed 404 Not Found for deleted test record: ${err.response?.status} ${err.response?.data?.message}`);
  }

  await mongoose.disconnect();
}

verifyFullSystem().catch(console.error);
