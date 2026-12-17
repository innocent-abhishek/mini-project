import axios from 'axios';

const BASE_URL = 'http://localhost:5000/api';

async function verifyCatalogAndDetails() {
  // 1. Admin login
  const loginRes = await axios.post(`${BASE_URL}/auth/login`, {
    email: 'admin123@gmail.com',
    password: 'Admin321_123',
    rememberMe: false,
  });

  const cookies = loginRes.headers['set-cookie'];
  const cookieHeader = cookies?.map((c) => c.split(';')[0]).join('; ');
  console.log('[OK] Logged in as Admin. Cookie received.');

  // 2. Fetch first page of patents (limit=10)
  const listRes = await axios.get(`${BASE_URL}/admin/patents?page=1&limit=10`, {
    headers: { Cookie: cookieHeader },
  });

  const { patents, total, page, pages } = listRes.data.data;
  console.log(`\n=== CATALOG OVERVIEW (Page ${page} of ${pages}, Total: ${total}) ===`);

  for (let i = 0; i < patents.length; i++) {
    const p = patents[i];
    console.log(`[Item ${i + 1}] ID: ${p._id} | Jur: ${p.jurisdiction} | Key: ${p.displayKey} | Title: "${p.title.slice(0, 45)}..." | Abstract len: ${(p.abstract || '').length} | URL: ${p.originalPatentUrl || 'NONE'}`);
  }

  // 3. Inspect details of 10 real records across jurisdictions (IN and US)
  console.log('\n=== DETAILED 10-RECORD VERIFICATION ACROSS JURISDICTIONS ===');
  for (let i = 0; i < Math.min(10, patents.length); i++) {
    const p = patents[i];
    const detailRes = await axios.get(`${BASE_URL}/admin/patents/${p._id}`, {
      headers: { Cookie: cookieHeader },
    });
    const d = detailRes.data.data;
    const hasAbs = Boolean(d.abstract && d.abstract.trim());
    console.log(`Record #${i + 1}: [${d.jurisdiction}] ${d.title.slice(0, 40)}...`);
    console.log(`   - ID: ${d._id}`);
    console.log(`   - Abstract present: ${hasAbs} (Length: ${(d.abstract || '').length})`);
    console.log(`   - Abstract snippet: "${(d.abstract || '').slice(0, 80)}..."`);
    console.log(`   - Original URL: ${d.originalPatentUrl || 'N/A'}`);
    console.log(`   - UI would render: ${hasAbs ? 'ACTUAL ABSTRACT PARAGRAPH' : 'FALLBACK MESSAGE'}`);
  }
}

verifyCatalogAndDetails().catch(console.error);
