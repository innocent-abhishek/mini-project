import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function test() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const col = mongoose.connection.db!.collection('patents');
  const docWithEmptyLower = await col.countDocuments({ abstract: '' });
  const docWithNullLower = await col.countDocuments({ abstract: null });
  const docWithEmptyUpper = await col.countDocuments({ Abstract: '' });
  const docWithNullUpper = await col.countDocuments({ Abstract: null });
  console.log('Docs with abstract empty string:', docWithEmptyLower);
  console.log('Docs with abstract null:', docWithNullLower);
  console.log('Docs with Abstract empty string:', docWithEmptyUpper);
  console.log('Docs with Abstract null:', docWithNullUpper);

  // Check sample document with both or one
  const sample = await col.findOne({ Abstract: { $exists: true } });
  console.log('Sample document keys:', Object.keys(sample || {}));
  console.log('Sample abstract:', sample?.abstract);
  console.log('Sample Abstract:', (sample?.Abstract || '').slice(0, 100));

  await mongoose.disconnect();
}
test().catch(console.error);
