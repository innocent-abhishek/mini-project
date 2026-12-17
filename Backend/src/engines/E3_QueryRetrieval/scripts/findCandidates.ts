import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function findCandidates() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const raw = mongoose.connection.db!.collection('patents');

  // 1. Standard non-empty abstract
  const doc1 = await raw.findOne({ _id: new mongoose.Types.ObjectId('6aec08d2c90c8f12de1a0aa3') });

  // 2. Empty abstract / placeholder ('-')
  const doc2 = await raw.findOne({ _id: new mongoose.Types.ObjectId('6aec08d4c90c8f12de1a16ab') });

  // 3. Missing Abstract field
  const doc3 = await raw.findOne({ _id: new mongoose.Types.ObjectId('6aec08d5c90c8f12de1a1c74') });

  // 4. Very long abstract
  const doc4 = await raw.findOne({ _id: new mongoose.Types.ObjectId('6aec08d4c90c8f12de1a177e') });

  // 5. Special characters / Unicode text (e.g. °C, Greek letters, etc.)
  const doc5 = await raw.findOne({
    Abstract: { $regex: /[°±α-ωΑ-Ω℃]/ }
  });

  const list = [
    { type: 'Standard Non-Empty', doc: doc1 },
    { type: 'Empty / Dash Placeholder', doc: doc2 },
    { type: 'Missing Abstract Field', doc: doc3 },
    { type: 'Very Long Abstract', doc: doc4 },
    { type: 'Unicode / Special Characters', doc: doc5 },
  ];

  for (const item of list) {
    console.log(`\n=== Candidate: ${item.type} ===`);
    if (!item.doc) {
      console.log('NOT FOUND');
      continue;
    }
    console.log('ID:', item.doc._id.toString());
    console.log('Display Key:', item.doc['Display Key'] || item.doc.displayKey);
    console.log('Title:', (item.doc.Title || item.doc.title)?.substring(0, 80));
    console.log('Has Abstract property:', 'Abstract' in item.doc);
    console.log('Has abstract property:', 'abstract' in item.doc);
    console.log('Abstract type:', typeof item.doc.Abstract);
    console.log('Abstract length:', item.doc.Abstract?.length || 0);
    console.log('Abstract snippet:', item.doc.Abstract?.substring(0, 150));
  }

  await mongoose.disconnect();
}

findCandidates().catch(console.error);
