import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import axios from 'axios';

async function testActualVsTest() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const col = mongoose.connection.db!.collection('patents');

  // 1. Check the exact record from the screenshot (6aec18ca4e179520bb6e6a2e)
  const exactTestDoc = await col.findOne({ _id: new mongoose.Types.ObjectId('6aec18ca4e179520bb6e6a2e') });
  console.log('=== 1. EXACT RECORD FROM SCREENSHOT ===');
  console.log('ID:', exactTestDoc?._id.toString());
  console.log('Title:', exactTestDoc?.title || exactTestDoc?.Title);
  console.log('Is it a test/mock record?', exactTestDoc?.createdBy ? 'YES (created by test script testAdminPatentsE2E.ts)' : 'NO');
  console.log('Does it have abstract in MongoDB?', {
    hasAbstractUpper: 'Abstract' in (exactTestDoc || {}),
    hasAbstractLower: 'abstract' in (exactTestDoc || {}),
    valUpper: exactTestDoc?.Abstract,
    valLower: exactTestDoc?.abstract
  });

  // Login as admin
  const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
    email: 'admin123@gmail.com',
    password: 'Admin321_123'
  });
  const cookie = loginRes.headers['set-cookie']?.join('; ') || '';

  // Hit API for this exact record
  const apiResTest = await axios.get('http://localhost:5000/api/admin/patents/6aec18ca4e179520bb6e6a2e', {
    headers: { Cookie: cookie }
  });
  console.log('API response for exact screenshot record:', {
    success: apiResTest.data.success,
    title: apiResTest.data.data.title,
    abstract: apiResTest.data.data.abstract,
    Abstract: apiResTest.data.data.Abstract
  });

  // 2. Now let's query 10 ACTUAL uploaded dataset records (from the 18,000 real dataset)
  console.log('\n=== 2. AUDITING 10 ACTUAL UPLOADED DATASET RECORDS ===');
  const actualDocs = await col.find({
    isDeleted: { $ne: true },
    Abstract: { $type: 'string', $regex: /\S/ },
    createdBy: { $exists: false } // actual dataset records do not have createdBy
  }).limit(10).toArray();

  console.log(`Found ${actualDocs.length} real dataset records.`);
  for (let i = 0; i < actualDocs.length; i++) {
    const doc = actualDocs[i];
    const apiRes = await axios.get(`http://localhost:5000/api/admin/patents/${doc._id}`, {
      headers: { Cookie: cookie }
    });

    const apiData = apiRes.data.data;
    const mongoAbstractLen = doc.Abstract?.length || 0;
    const apiAbstractLen = apiData.abstract?.length || 0;

    console.log(`Record ${i + 1}: [${doc.Jurisdiction || doc.jurisdiction}] ${doc._id.toString()}`);
    console.log(`  Title: ${(doc.Title || doc.title || '').slice(0, 50)}...`);
    console.log(`  MongoDB Abstract: Present (${mongoAbstractLen} chars), begins: "${(doc.Abstract || '').slice(0, 50)}..."`);
    console.log(`  API Response Abstract: Present (${apiAbstractLen} chars), begins: "${(apiData.abstract || '').slice(0, 50)}..."`);
    console.log(`  Match: ${doc.Abstract === apiData.abstract ? 'EXACT 100% MATCH' : 'MISMATCH'}\n`);
  }

  await mongoose.disconnect();
}

testActualVsTest().catch(console.error);
