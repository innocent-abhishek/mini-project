import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function testSearch() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const raw = mongoose.connection.db!.collection('patents');
  const reg = new RegExp('convolution', 'i');

  const count = await raw.countDocuments({
    isDeleted: { $ne: true },
    $or: [{ abstract: reg }, { Abstract: reg }]
  });
  console.log('Matches for "convolution" in abstract/Abstract:', count);

  const sample = await raw.find({
    isDeleted: { $ne: true },
    $or: [{ abstract: reg }, { Abstract: reg }]
  }).limit(2).toArray();

  sample.forEach((s, idx) => {
    console.log(`Match ${idx + 1}:`, {
      _id: s._id,
      title: s.Title || s.title,
      abstractSnippet: (s.Abstract || s.abstract)?.substring(0, 100),
    });
  });

  await mongoose.disconnect();
}

testSearch().catch(console.error);
