import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { Patent } from '../models/Patent';

async function audit() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const raw = mongoose.connection.db!.collection('patents');

  // Let's check what jurisdiction fields exist across documents
  const sampleDocs = await raw.find().limit(20).toArray();
  console.log('--- Sample Document Jurisdiction Values ---');
  sampleDocs.slice(0, 5).forEach((d, idx) => {
    console.log(`Doc ${idx + 1}:`, {
      _id: d._id,
      Jurisdiction: d.Jurisdiction,
      jurisdiction: d.jurisdiction,
      'Simple Family Member Jurisdictions': d['Simple Family Member Jurisdictions'],
      'Extended Family Member Jurisdictions': d['Extended Family Member Jurisdictions'],
      'Display Key': d['Display Key'],
    });
  });

  // Let's run distinct on Jurisdiction and jurisdiction
  const distJurisdiction = await raw.distinct('Jurisdiction');
  const distjurisdictionLower = await raw.distinct('jurisdiction');
  console.log('\n--- Distinct Jurisdiction values (raw collection) ---');
  console.log('Jurisdiction (capital):', distJurisdiction);
  console.log('jurisdiction (lower):', distjurisdictionLower);

  // Let's run aggregation on Jurisdiction
  const aggUpper = await raw.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $project: { j: '$Jurisdiction' } },
    { $match: { j: { $exists: true, $ne: '' } } },
    { $group: { _id: '$j', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 10 }
  ]).toArray();
  console.log('\n--- Aggregation on Jurisdiction (upper):', aggUpper);

  // Let's check what $ifNull: ['$jurisdiction', '$Jurisdiction'] does if jurisdiction field was created on some docs
  const aggIfNull = await raw.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $project: { j: { $ifNull: ['$jurisdiction', '$Jurisdiction'] } } },
    { $match: { j: { $exists: true, $ne: '' } } },
    { $group: { _id: '$j', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 10 }
  ]).toArray();
  console.log('\n--- Aggregation with $ifNull:', aggIfNull);

  // Let's check if any documents have strange values in Jurisdiction or jurisdiction
  const strangeJurisdictions = await raw.find({
    $or: [
      { Jurisdiction: { $regex: /;;/ } },
      { jurisdiction: { $regex: /;;/ } },
      { Jurisdiction: { $regex: /\d/ } },
      { jurisdiction: { $regex: /\d/ } }
    ]
  }).limit(5).toArray();
  console.log('\n--- Documents with strange Jurisdiction values (semicolons/digits):', strangeJurisdictions.length);
  strangeJurisdictions.forEach(d => {
    console.log({
      _id: d._id,
      Jurisdiction: d.Jurisdiction,
      jurisdiction: d.jurisdiction,
      Title: d.Title || d.title
    });
  });

  await mongoose.disconnect();
}

audit().catch(console.error);
