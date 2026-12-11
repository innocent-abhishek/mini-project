import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function verifyStats() {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: 'patentfind' });
  const col = mongoose.connection.db!.collection('patents');

  const total = await col.countDocuments();
  const withCreatedAt = await col.countDocuments({ createdAt: { $exists: true } });
  
  // Non-empty abstracts
  const nonEmptyAbstractCount = await col.countDocuments({
    $or: [
      { Abstract: { $type: 'string', $regex: /\S/ } },
      { abstract: { $type: 'string', $regex: /\S/ } },
      { ABSTRACT: { $type: 'string', $regex: /\S/ } }
    ]
  });

  const missingOrEmptyAbstractCount = total - nonEmptyAbstractCount;

  console.log('=== POST-CLEANUP DATABASE STATISTICS ===');
  console.log(`Total documents: ${total}`);
  console.log(`Documents with createdAt (Mongoose/test artifacts): ${withCreatedAt}`);
  console.log(`Documents with non-empty Abstract: ${nonEmptyAbstractCount}`);
  console.log(`Documents with missing or empty Abstract: ${missingOrEmptyAbstractCount}`);

  // Inspect first 5 documents returned by default sort (since createdAt no longer exists on any doc)
  // Let's check how the catalog sorts when createdAt doesn't exist
  const sampleDocs = await col.find({}).limit(5).toArray();
  console.log('\nSample original records from database:');
  sampleDocs.forEach((d, idx) => {
    console.log(`[${idx + 1}] ID: ${d._id} | Title: "${(d.Title || d.title || '').slice(0, 50)}..." | Has Abstract: ${!!d.Abstract} | Abstract len: ${(d.Abstract || '').length}`);
  });

  await mongoose.disconnect();
}

verifyStats().catch(console.error);
