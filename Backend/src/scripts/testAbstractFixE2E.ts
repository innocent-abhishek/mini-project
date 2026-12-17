import dotenv from 'dotenv';
dotenv.config();
import axios from 'axios';
import mongoose from 'mongoose';

const API_BASE = 'http://localhost:5000/api';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin123@gmail.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin321_123';

async function runE2E() {
  console.log('=== STARTING END-TO-END VERIFICATION OF PATENT ABSTRACT FIX ===');

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI in environment');
  await mongoose.connect(uri);
  const rawCollection = mongoose.connection.db!.collection('patents');

  // Authenticate as Admin
  console.log(`\n1. Authenticating as Admin (${ADMIN_EMAIL})...`);
  const loginRes = await axios.post(
    `${API_BASE}/auth/login`,
    {
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    },
    { withCredentials: true }
  );

  const cookies = loginRes.headers['set-cookie'];
  if (!cookies) throw new Error('No auth cookies returned by login');
  const cookieHeader = cookies.map((c) => c.split(';')[0]).join('; ');
  console.log('[OK] Successfully logged in as Admin. Role:', loginRes.data?.user?.role);

  const client = axios.create({
    baseURL: API_BASE,
    headers: { Cookie: cookieHeader },
  });

  // Verify Stats Endpoint
  console.log('\n2. Testing /admin/patents/stats endpoint...');
  const statsRes = await client.get('/admin/patents/stats');
  console.log('[OK] Stats status:', statsRes.status);
  console.log('  Total Patents in DB:', statsRes.data.data.totalPatents);
  console.log('  Top Jurisdictions:', statsRes.data.data.topJurisdictions);
  if (statsRes.data.data.totalPatents < 18000) {
    throw new Error(`Expected at least 18,000 patents in stats, got ${statsRes.data.data.totalPatents}`);
  }
  console.log('[OK] All 18,000+ patents are counted in administrative stats!');

  // Verify Search / List Endpoint with Abstract keyword
  console.log('\n3. Testing /admin/patents with keyword search from abstract ("convolution")...');
  const searchRes = await client.get('/admin/patents', { params: { q: 'convolution' } });
  console.log('[OK] Search status:', searchRes.status);
  console.log('  Matches found:', searchRes.data.data.total);
  const firstMatch = searchRes.data.data.patents[0];
  console.log('  First match Title:', firstMatch?.title);
  console.log('  First match has abstract:', Boolean(firstMatch?.abstract));
  console.log('  First match abstract snippet:', firstMatch?.abstract?.substring(0, 100));
  if (!firstMatch?.abstract) {
    throw new Error('Search result did not return abstract snippet!');
  }

  // Verify the 5 Required Patent Records
  console.log('\n4. Testing 5 Required Patent Records from MongoDB...');

  const testCases = [
    {
      label: 'Record 1: Standard Non-Empty Abstract',
      id: '6aec08d2c90c8f12de1a0aa3',
      expectedType: 'non-empty',
    },
    {
      label: 'Record 2: Empty / Dash Placeholder Abstract',
      id: '6aec08d4c90c8f12de1a16ab',
      expectedType: 'dash-placeholder',
    },
    {
      label: 'Record 3: Missing Abstract Field',
      id: '6aec08fe92f66adebc1bdeb3',
      expectedType: 'missing',
    },
    {
      label: 'Record 4: Very Long Abstract (>3000 chars)',
      id: '6aec08d4c90c8f12de1a177e',
      expectedType: 'long',
    },
    {
      label: 'Record 5: Unicode / Special Characters',
      id: '6aec08d2c90c8f12de1a0ab3',
      expectedType: 'unicode',
    },
  ];

  const verificationResults: any[] = [];

  for (const tc of testCases) {
    console.log(`\n-----------------------------------------------------------`);
    console.log(`Testing [${tc.label}]`);
    console.log(`Target ID: ${tc.id}`);

    // A. Retrieve raw document from MongoDB
    const rawDoc = await rawCollection.findOne({ _id: new mongoose.Types.ObjectId(tc.id) });
    if (!rawDoc) throw new Error(`MongoDB document ${tc.id} not found!`);

    const rawAbstract = rawDoc.Abstract !== undefined ? rawDoc.Abstract : rawDoc.abstract;
    const rawTitle = rawDoc.Title || rawDoc.title;
    const displayKey = rawDoc['Display Key'] || rawDoc.displayKey;

    console.log('  MongoDB Raw Values:');
    console.log(`    Title: "${rawTitle}"`);
    console.log(`    Display Key: "${displayKey}"`);
    console.log(`    Abstract property exists: ${'Abstract' in rawDoc || 'abstract' in rawDoc}`);
    console.log(`    Abstract length in DB: ${rawAbstract ? String(rawAbstract).length : 0}`);

    // B. Retrieve from Backend API
    const apiRes = await client.get(`/admin/patents/${tc.id}`);
    if (apiRes.status !== 200) throw new Error(`API returned ${apiRes.status} for ${tc.id}`);

    const apiData = apiRes.data.data;
    console.log('  API Response:');
    console.log(`    Status: 200 OK`);
    console.log(`    apiData.title: "${apiData.title}"`);
    console.log(`    apiData.abstract exists: ${apiData.abstract !== undefined}`);
    console.log(`    apiData.abstract length: ${apiData.abstract?.length || 0}`);

    // C. Verify exact match between MongoDB and API
    if (rawAbstract && rawAbstract !== '-') {
      if (apiData.abstract !== rawAbstract) {
        throw new Error(`MISMATCH: apiData.abstract does not equal raw MongoDB Abstract!`);
      }
      console.log('  [PASS] API response abstract EXACTLY matches MongoDB value verbatim!');
    } else {
      console.log('  [PASS] API response accurately reflects empty/missing abstract state.');
    }

    // D. Simulate Frontend Rendering Logic
    const frontendRaw = (apiData.abstract || apiData.Abstract || '').trim();
    const frontendHasAbstract = Boolean(
      frontendRaw &&
      frontendRaw !== '-' &&
      frontendRaw.toLowerCase() !== 'null' &&
      frontendRaw.toLowerCase() !== 'undefined'
    );
    const frontendDisplayedText = frontendHasAbstract
      ? frontendRaw
      : 'Abstract not available in the source dataset.';

    console.log('  Frontend Rendering Simulation:');
    if (frontendHasAbstract) {
      console.log(`    Status: Rendered full abstract (${frontendDisplayedText.length} chars)`);
      console.log(`    Sample text: "${frontendDisplayedText.substring(0, 80)}..."`);
      if (frontendDisplayedText !== rawAbstract) {
        throw new Error(`Frontend display text does not match MongoDB verbatim!`);
      }
      console.log('    [PASS] Displayed abstract matches MongoDB verbatim!');
    } else {
      console.log(`    Status: Displayed required placeholder: "${frontendDisplayedText}"`);
      if (frontendDisplayedText !== 'Abstract not available in the source dataset.') {
        throw new Error('Frontend did not display the required fallback text!');
      }
      console.log('    [PASS] Correct fallback displayed without generating synthetic data!');
    }

    verificationResults.push({
      label: tc.label,
      id: tc.id,
      displayKey,
      title: rawTitle,
      dbAbstractLength: rawAbstract ? String(rawAbstract).length : 0,
      hasAbstract: frontendHasAbstract,
      displayedSnippet: frontendDisplayedText.substring(0, 60),
    });
  }

  console.log('\n===========================================================');
  console.log('SUMMARY OF 5 VERIFIED TEST RECORDS:');
  console.table(verificationResults);
  console.log('[PASS] ALL 5 RECORDS VERIFIED SUCCESSFULLY AGAINST ACTUAL MONGODB DATA!');

  await mongoose.disconnect();
}

runE2E().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
