import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function checkMissingDocs() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const raw = mongoose.connection.db!.collection('patents');

  const missingList = await raw.find({ Abstract: { $exists: false } }).limit(5).toArray();
  console.log('Sample docs without Abstract field:');
  missingList.forEach((d, i) => {
    console.log(`Doc ${i + 1}:`, {
      _id: d._id,
      keys: Object.keys(d),
      Title: d.Title || d.title,
      displayKey: d['Display Key'] || d.displayKey,
      jurisdiction: d.Jurisdiction || d.jurisdiction,
    });
  });

  // Also check if there are documents with Title present but Abstract is missing or empty or null
  const withTitleNoAbstract = await raw.find({
    $and: [
      { $or: [{ Title: { $exists: true, $ne: '' } }, { title: { $exists: true, $ne: '' } }] },
      { $or: [{ Abstract: { $exists: false } }, { Abstract: null }, { Abstract: '' }, { Abstract: '-' }] }
    ]
  }).limit(5).toArray();
  console.log('\nSample docs WITH Title but empty/dash/missing Abstract:');
  withTitleNoAbstract.forEach((d, i) => {
    console.log(`Doc ${i + 1}:`, {
      _id: d._id,
      Title: d.Title || d.title,
      'Display Key': d['Display Key'] || d.displayKey,
      Abstract: d.Abstract,
    });
  });

  await mongoose.disconnect();
}

checkMissingDocs().catch(console.error);
