import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function check() {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: 'patentfind' });
  const col = mongoose.connection.db!.collection('patents');

  const total = await col.countDocuments();
  const withCreatedAt = await col.countDocuments({ createdAt: { $exists: true } });
  const withoutCreatedAt = await col.countDocuments({ createdAt: { $exists: false } });
  const testLensId = await col.countDocuments({
    $or: [
      { 'Lens ID': { $regex: /099-111-222-333|100-200-300-400|LENS-/i } },
      { lensId: { $regex: /099-111-222-333|100-200-300-400|LENS-/i } }
    ]
  });

  console.log('--- SUMMARY STATS ---');
  console.log('Total documents:', total);
  console.log('Documents with createdAt:', withCreatedAt);
  console.log('Documents without createdAt (Original uploaded CSV):', withoutCreatedAt);
  console.log('Confirmed test records matching test patterns:', testLensId);

  await mongoose.disconnect();
}

check().catch(console.error);
