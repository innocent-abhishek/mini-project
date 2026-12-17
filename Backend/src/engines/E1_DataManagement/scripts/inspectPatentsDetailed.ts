import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { Patent } from '../models/Patent';

async function run() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);
  const db = mongoose.connection.db!;
  const rawPatents = db.collection('patents');

  const totalRaw = await rawPatents.countDocuments();
  console.log('=== 1. TOTAL RECORDS IN RAW COLLECTION ===');
  console.log(`Total count: ${totalRaw}`);

  // Field names analysis on raw collection
  const sampleDocs = await rawPatents.find().limit(50).toArray();
  const allFieldNames = new Set<string>();
  sampleDocs.forEach(doc => {
    Object.keys(doc).forEach(k => allFieldNames.add(k));
  });
  console.log('\n=== 2. FIELD NAMES IN SAMPLE RAW DOCUMENTS ===');
  console.log(Array.from(allFieldNames).sort());

  // Check variations of Abstract
  const hasCapitalAbstract = await rawPatents.countDocuments({ Abstract: { $exists: true } });
  const hasLowerAbstract = await rawPatents.countDocuments({ abstract: { $exists: true } });
  const hasUpperAbstract = await rawPatents.countDocuments({ ABSTRACT: { $exists: true } });

  console.log('\n=== 3. ABSTRACT FIELD CAPITALIZATION STATS ===');
  console.log(`'Abstract' (capital A) exists: ${hasCapitalAbstract}`);
  console.log(`'abstract' (lowercase a) exists: ${hasLowerAbstract}`);
  console.log(`'ABSTRACT' (all caps) exists: ${hasUpperAbstract}`);

  // Check types and empty/non-empty for 'Abstract' and 'abstract'
  const nonEmptyCapital = await rawPatents.countDocuments({
    Abstract: { $exists: true, $ne: null, $nin: ['', 'null', 'undefined', '-'] }
  });
  const emptyOrNullCapital = await rawPatents.countDocuments({
    $or: [
      { Abstract: { $exists: false } },
      { Abstract: null },
      { Abstract: '' },
      { Abstract: '-' }
    ]
  });

  const nonEmptyLower = await rawPatents.countDocuments({
    abstract: { $exists: true, $ne: null, $nin: ['', 'null', 'undefined', '-'] }
  });

  console.log('\n=== 4. ABSTRACT VALUES BREAKDOWN ===');
  console.log(`Non-empty 'Abstract': ${nonEmptyCapital}`);
  console.log(`Empty/null/missing 'Abstract': ${emptyOrNullCapital}`);
  console.log(`Non-empty 'abstract': ${nonEmptyLower}`);

  // String types
  const stringTypeCount = await rawPatents.countDocuments({ Abstract: { $type: 'string' } });
  const nonStringCount = await rawPatents.countDocuments({
    Abstract: { $exists: true, $not: { $type: 'string' } }
  });
  console.log(`Type is string for 'Abstract': ${stringTypeCount}`);
  console.log(`Type is NOT string for 'Abstract': ${nonStringCount}`);

  // Inspect sample documents with non-empty Abstract
  console.log('\n=== 5. SAMPLES WITH NON-EMPTY ABSTRACT ===');
  const samplesWithAbstract = await rawPatents.find({
    Abstract: { $exists: true, $ne: '' }
  }).limit(3).toArray();
  samplesWithAbstract.forEach((s, idx) => {
    console.log(`\nSample ${idx + 1}:`);
    console.log(`  ID: ${s._id}`);
    console.log(`  Title / title: ${s.Title || s.title}`);
    console.log(`  Abstract length: ${s.Abstract?.length}`);
    console.log(`  Abstract preview: ${s.Abstract?.substring(0, 150)}...`);
  });

  // Inspect sample documents with empty or missing Abstract
  console.log('\n=== 6. SAMPLES WITH EMPTY/MISSING ABSTRACT ===');
  const samplesEmptyAbstract = await rawPatents.find({
    $or: [
      { Abstract: { $exists: false } },
      { Abstract: null },
      { Abstract: '' }
    ]
  }).limit(3).toArray();
  samplesEmptyAbstract.forEach((s, idx) => {
    console.log(`\nSample ${idx + 1}:`);
    console.log(`  ID: ${s._id}`);
    console.log(`  Title / title: ${s.Title || s.title}`);
    console.log(`  Abstract field exists: ${'Abstract' in s}, abstract exists: ${'abstract' in s}`);
    console.log(`  Abstract value: ${JSON.stringify(s.Abstract)}`);
  });

  // Compare Mongoose hydrated, lean, and raw queries on one ID
  if (samplesWithAbstract.length > 0) {
    const testId = samplesWithAbstract[0]._id;
    console.log(`\n=== 7. TESTING MONGOOSE QUERY vs LEAN vs RAW on ID: ${testId} ===`);
    const mongooseDoc = await Patent.findById(testId);
    console.log('Mongoose findById (hydrated):', {
      title: mongooseDoc?.title,
      abstract: mongooseDoc?.abstract,
      allKeysOnDoc: Object.keys(mongooseDoc?.toObject() || {}),
      rawGetAbstract: mongooseDoc?.get('Abstract'),
      rawGetabstract: mongooseDoc?.get('abstract')
    });

    const mongooseLean = await Patent.findById(testId).lean();
    console.log('Mongoose findById.lean():', {
      keys: Object.keys(mongooseLean || {}),
      hasAbstract: 'Abstract' in (mongooseLean || {}),
      hasLowerAbstract: 'abstract' in (mongooseLean || {}),
      abstractVal: (mongooseLean as any)?.abstract,
      AbstractVal: (mongooseLean as any)?.Abstract?.substring(0, 60),
    });

    const findOneWithIsDeleted = await Patent.findOne({ _id: testId, isDeleted: false }).lean();
    console.log('findOne with isDeleted: false:', findOneWithIsDeleted ? 'FOUND' : 'NOT FOUND (null!)');

    const findOneWithoutIsDeleted = await Patent.findOne({ _id: testId, isDeleted: { $ne: true } }).lean();
    console.log('findOne with isDeleted: { $ne: true }:', findOneWithoutIsDeleted ? 'FOUND' : 'NOT FOUND (null!)');
  }

  // Count how many have isDeleted
  const hasIsDeletedField = await rawPatents.countDocuments({ isDeleted: { $exists: true } });
  console.log(`\n=== 8. IS_DELETED FIELD STATS ===`);
  console.log(`Records with isDeleted field: ${hasIsDeletedField} / ${totalRaw}`);

  await mongoose.disconnect();
}

run().catch(console.error);
