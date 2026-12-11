import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function checkExactRecord() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI missing');
  await mongoose.connect(uri);
  const db = mongoose.connection.db!;
  const col = db.collection('patents');

  const targetIdStr = '6aec18b94e179520bb6e6a2e';
  console.log('Searching for target ID:', targetIdStr);

  let doc = null;
  try {
    const objId = new mongoose.Types.ObjectId(targetIdStr);
    doc = await col.findOne({ _id: objId });
  } catch (err: any) {
    console.log('Error creating ObjectId:', err.message);
  }

  if (!doc) {
    console.log('Document not found with ObjectId, searching as string _id...');
    doc = await col.findOne({ _id: targetIdStr as any });
  }

  if (!doc) {
    console.log('Still not found! Let us search for similar IDs (prefix 6aec18)...');
    const similar = await col.find({ _id: { $gte: new mongoose.Types.ObjectId('6aec18000000000000000000'), $lte: new mongoose.Types.ObjectId('6aec19000000000000000000') } }).limit(10).toArray();
    console.log('Found similar IDs count:', similar.length);
    similar.forEach(d => console.log('Similar ID:', d._id.toString(), d.title || d.Title));

    // Also check if there's any ID ending in bb6e6a2e
    const allRecent = await col.find({}).sort({ _id: -1 }).limit(20).toArray();
    console.log('\n20 most recent IDs in database:');
    allRecent.forEach(d => console.log(d._id.toString(), '|', d.displayKey || d['Display Key'], '|', (d.title || d.Title || '').slice(0, 40)));
  } else {
    console.log('\n=== EXACT DOCUMENT FOUND ===');
    console.log('_id:', doc._id.toString());
    console.log('Title (Pascal):', doc.Title ? doc.Title.slice(0, 80) : undefined);
    console.log('title (camel):', doc.title ? doc.title.slice(0, 80) : undefined);
    console.log('Display Key:', doc['Display Key'] || doc.displayKey);
    console.log('Lens ID:', doc['Lens ID'] || doc.lensId);
    console.log('URL:', doc.URL);
    console.log('originalPatentUrl:', doc.originalPatentUrl);
    console.log('isDeleted:', doc.isDeleted);
    console.log('All document keys:', Object.keys(doc));

    console.log('\n--- Abstract Fields Diagnostic ---');
    console.log('Has "Abstract":', 'Abstract' in doc, 'Type:', typeof doc.Abstract, 'Length:', doc.Abstract?.length);
    console.log('Has "abstract":', 'abstract' in doc, 'Type:', typeof doc.abstract, 'Length:', doc.abstract?.length);
    console.log('Has "ABSTRACT":', 'ABSTRACT' in doc, 'Type:', typeof doc.ABSTRACT, 'Length:', doc.ABSTRACT?.length);

    if (doc.Abstract) console.log('Abstract excerpt:', String(doc.Abstract).slice(0, 100));
    if (doc.abstract) console.log('abstract excerpt:', String(doc.abstract).slice(0, 100));
    if (doc.ABSTRACT) console.log('ABSTRACT excerpt:', String(doc.ABSTRACT).slice(0, 100));
  }

  await mongoose.disconnect();
}

checkExactRecord().catch(console.error);
