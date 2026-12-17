import dotenv from 'dotenv';
dotenv.config();
import axios from 'axios';

async function testBrowserDataPath() {
  console.log('=== TRACING LIVE BROWSER DATA PATH ===\n');

  // 1. Authenticate with frontend / backend
  const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
    email: 'admin123@gmail.com',
    password: 'Admin321_123',
  });
  const cookie = loginRes.headers['set-cookie']?.join('; ') || '';
  console.log('Logged in successfully. Session cookie acquired.');

  // Test 1: The screenshot record (6aec18ca4e179520bb6e6a2e)
  console.log('\n--- 1. Testing Screenshot Record (6aec18ca4e179520bb6e6a2e) ---');
  const res1 = await axios.get('http://localhost:5000/api/admin/patents/6aec18ca4e179520bb6e6a2e', {
    headers: { Cookie: cookie },
  });
  const p1 = res1.data.data;
  console.log('Title:', p1.title);
  console.log('patent.abstract:', JSON.stringify(p1.abstract));
  console.log('patent.Abstract:', JSON.stringify(p1.Abstract));

  // Emulate PatentDetailsPage.tsx logic:
  const rawAbstract1 = (p1?.abstract || p1?.Abstract || '').trim();
  const hasAbstract1 = Boolean(
    rawAbstract1 &&
    rawAbstract1 !== '-' &&
    rawAbstract1.toLowerCase() !== 'null' &&
    rawAbstract1.toLowerCase() !== 'undefined'
  );
  const abstractContent1 = hasAbstract1 ? rawAbstract1 : null;
  console.log('hasAbstract:', hasAbstract1);
  console.log('abstractContent:', abstractContent1);
  console.log('UI renders:', abstractContent1 ? 'ACTUAL ABSTRACT' : '"Abstract not available in the source dataset."');

  // Test 2: An actual uploaded dataset record (6aec08d2c90c8f12de1a0aa3)
  console.log('\n--- 2. Testing Actual Uploaded Dataset Record (6aec08d2c90c8f12de1a0aa3) ---');
  const res2 = await axios.get('http://localhost:5000/api/admin/patents/6aec08d2c90c8f12de1a0aa3', {
    headers: { Cookie: cookie },
  });
  const p2 = res2.data.data;
  console.log('Title:', p2.title);
  console.log('patent.abstract length:', p2.abstract?.length);
  console.log('patent.Abstract length:', p2.Abstract?.length);
  console.log('Abstract excerpt:', (p2.abstract || '').slice(0, 100));

  // Emulate PatentDetailsPage.tsx logic:
  const rawAbstract2 = (p2?.abstract || p2?.Abstract || '').trim();
  const hasAbstract2 = Boolean(
    rawAbstract2 &&
    rawAbstract2 !== '-' &&
    rawAbstract2.toLowerCase() !== 'null' &&
    rawAbstract2.toLowerCase() !== 'undefined'
  );
  const abstractContent2 = hasAbstract2 ? rawAbstract2 : null;
  console.log('hasAbstract:', hasAbstract2);
  console.log('abstractContent length:', abstractContent2?.length);
  console.log('UI renders:', abstractContent2 ? 'ACTUAL ABSTRACT (VISIBLE IN BROWSER)' : '"Abstract not available in the source dataset."');

  // Test 3: Catalog list query (how patents appear in ManagePatentsPage)
  console.log('\n--- 3. Testing Manage Patents Catalog (First 5 records returned to browser) ---');
  const listRes = await axios.get('http://localhost:5000/api/admin/patents?page=1&limit=5', {
    headers: { Cookie: cookie },
  });
  const patentsList = listRes.data.data.patents;
  patentsList.forEach((p: any, idx: number) => {
    const raw = (p.abstract || p.Abstract || '').trim();
    const has = Boolean(raw && raw !== '-' && raw.toLowerCase() !== 'null' && raw.toLowerCase() !== 'undefined');
    console.log(`[Card ${idx + 1}] ID: ${p._id} | Title: "${p.title.slice(0, 45)}..." | Abstract length: ${raw.length} | Has Abstract: ${has}`);
  });
}

testBrowserDataPath().catch(console.error);
