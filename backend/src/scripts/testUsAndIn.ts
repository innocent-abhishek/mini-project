import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import axios from 'axios';

async function testUsAndIn() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const col = mongoose.connection.db!.collection('patents');

  const testEmail = process.env.TEST_USER_EMAIL;
  const testPassword = process.env.TEST_USER_PASSWORD;
  if (!testEmail || !testPassword) {
    throw new Error('Set TEST_USER_EMAIL and TEST_USER_PASSWORD before running this script.');
  }

  const loginRes = await axios.post('http://localhost:5000/api/auth/login', {
    email: testEmail,
    password: testPassword
  });
  const cookie = loginRes.headers['set-cookie']?.join('; ') || '';

  // 5 US real records
  const usDocs = await col.find({
    isDeleted: { $ne: true },
    Jurisdiction: 'US',
    Abstract: { $type: 'string', $regex: /\S/ },
    createdBy: { $exists: false }
  }).limit(5).toArray();

  // 5 IN real records
  const inDocs = await col.find({
    isDeleted: { $ne: true },
    Jurisdiction: 'IN',
    Abstract: { $type: 'string', $regex: /\S/ },
    createdBy: { $exists: false }
  }).limit(5).toArray();

  console.log('=== 5 US REAL DATASET RECORDS ===');
  for (const doc of usDocs) {
    const apiRes = await axios.get(`http://localhost:5000/api/admin/patents/${doc._id}`, { headers: { Cookie: cookie } });
    console.log(`US Doc ${doc._id}: MongoLen=${doc.Abstract?.length}, ApiLen=${apiRes.data.data.abstract?.length}, Match=${doc.Abstract === apiRes.data.data.abstract}`);
  }

  console.log('\n=== 5 IN REAL DATASET RECORDS ===');
  for (const doc of inDocs) {
    const apiRes = await axios.get(`http://localhost:5000/api/admin/patents/${doc._id}`, { headers: { Cookie: cookie } });
    console.log(`IN Doc ${doc._id}: MongoLen=${doc.Abstract?.length}, ApiLen=${apiRes.data.data.abstract?.length}, Match=${doc.Abstract === apiRes.data.data.abstract}`);
  }

  await mongoose.disconnect();
}

testUsAndIn().catch(console.error);
