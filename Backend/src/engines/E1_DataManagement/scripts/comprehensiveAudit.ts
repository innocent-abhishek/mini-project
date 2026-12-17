import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';

async function runAudit() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI in environment');
  await mongoose.connect(uri);

  const db = mongoose.connection.db!;
  const patentsCol = db.collection('patents');

  const totalDocs = await patentsCol.countDocuments();
  const deletedDocs = await patentsCol.countDocuments({ isDeleted: true });
  const activeDocs = await patentsCol.countDocuments({ isDeleted: { $ne: true } });

  console.log('=== COLLECTION OVERVIEW ===');
  console.log(`Total documents: ${totalDocs}`);
  console.log(`Soft-deleted: ${deletedDocs}`);
  console.log(`Active documents (isDeleted != true): ${activeDocs}`);

  // 1. ABSTRACT AUDIT
  console.log('\n=== 1. ABSTRACT FIELD AUDIT ===');
  const countWithAbstractUpper = await patentsCol.countDocuments({ Abstract: { $exists: true } });
  const countWithAbstractLower = await patentsCol.countDocuments({ abstract: { $exists: true } });
  const countWithBoth = await patentsCol.countDocuments({ Abstract: { $exists: true }, abstract: { $exists: true } });
  const countWithNeither = await patentsCol.countDocuments({ Abstract: { $exists: false }, abstract: { $exists: false } });

  // Types of Abstract
  const typeAggUpper = await patentsCol.aggregate([
    { $project: { type: { $type: '$Abstract' } } },
    { $group: { _id: '$type', count: { $sum: 1 } } }
  ]).toArray();

  const typeAggLower = await patentsCol.aggregate([
    { $project: { type: { $type: '$abstract' } } },
    { $group: { _id: '$type', count: { $sum: 1 } } }
  ]).toArray();

  // Content analysis: non-empty, empty string, whitespace only
  const upperNonEmpty = await patentsCol.countDocuments({
    Abstract: { $type: 'string', $regex: /\S/ }
  });
  const lowerNonEmpty = await patentsCol.countDocuments({
    abstract: { $type: 'string', $regex: /\S/ }
  });
  const eitherNonEmpty = await patentsCol.countDocuments({
    $or: [
      { Abstract: { $type: 'string', $regex: /\S/ } },
      { abstract: { $type: 'string', $regex: /\S/ } }
    ]
  });

  const upperWhitespaceOrEmpty = await patentsCol.countDocuments({
    Abstract: { $type: 'string', $not: /\S/ }
  });
  const lowerWhitespaceOrEmpty = await patentsCol.countDocuments({
    abstract: { $type: 'string', $not: /\S/ }
  });

  console.log(`Records with 'Abstract' (upper): ${countWithAbstractUpper}`);
  console.log(`Records with 'abstract' (lower): ${countWithAbstractLower}`);
  console.log(`Records with both: ${countWithBoth}`);
  console.log(`Records with neither: ${countWithNeither}`);
  console.log(`Type breakdown of 'Abstract':`, typeAggUpper);
  console.log(`Type breakdown of 'abstract':`, typeAggLower);
  console.log(`'Abstract' (upper) non-empty (has non-whitespace): ${upperNonEmpty}`);
  console.log(`'abstract' (lower) non-empty (has non-whitespace): ${lowerNonEmpty}`);
  console.log(`Either 'Abstract' or 'abstract' non-empty: ${eitherNonEmpty}`);
  console.log(`'Abstract' (upper) empty or whitespace only: ${upperWhitespaceOrEmpty}`);
  console.log(`'abstract' (lower) empty or whitespace only: ${lowerWhitespaceOrEmpty}`);

  // 2. JURISDICTION AUDIT
  console.log('\n=== 2. JURISDICTION AUDIT ===');
  const countWithJurisdictionUpper = await patentsCol.countDocuments({ Jurisdiction: { $exists: true } });
  const countWithJurisdictionLower = await patentsCol.countDocuments({ jurisdiction: { $exists: true } });

  // Top raw Jurisdiction values
  const rawJurisdictionsUpper = await patentsCol.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $group: { _id: '$Jurisdiction', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 20 }
  ]).toArray();

  const rawJurisdictionsLower = await patentsCol.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $group: { _id: '$jurisdiction', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 20 }
  ]).toArray();

  // Pattern categorization
  const validCodes = await patentsCol.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $project: { j: { $ifNull: ['$jurisdiction', '$Jurisdiction'] } } },
    { $match: { j: { $regex: /^[A-Za-z]{2,4}$/ } } },
    { $group: { _id: { $toUpper: '$j' }, count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]).toArray();

  const dirtySemicolons = await patentsCol.countDocuments({
    isDeleted: { $ne: true },
    $or: [
      { Jurisdiction: { $regex: /;/ } },
      { jurisdiction: { $regex: /;/ } }
    ]
  });

  const dirtyDigits = await patentsCol.countDocuments({
    isDeleted: { $ne: true },
    $or: [
      { Jurisdiction: { $regex: /\d/ } },
      { jurisdiction: { $regex: /\d/ } }
    ]
  });

  const sampleDirty = await patentsCol.find({
    isDeleted: { $ne: true },
    $or: [
      { Jurisdiction: { $regex: /;/ } },
      { jurisdiction: { $regex: /;/ } }
    ]
  }).limit(5).toArray();

  console.log(`With 'Jurisdiction' (upper): ${countWithJurisdictionUpper}`);
  console.log(`With 'jurisdiction' (lower): ${countWithJurisdictionLower}`);
  console.log('Top raw Jurisdiction (upper):', rawJurisdictionsUpper);
  console.log('Top raw jurisdiction (lower):', rawJurisdictionsLower);
  console.log('Valid jurisdiction codes (2-4 letters):', validCodes);
  console.log(`Dirty values containing semicolons (;): ${dirtySemicolons}`);
  console.log(`Dirty values containing digits: ${dirtyDigits}`);
  console.log('Sample dirty records:', sampleDirty.map(d => ({
    _id: d._id,
    displayKey: d['Display Key'] || d.displayKey,
    title: (d.Title || d.title || '').slice(0, 40),
    Jurisdiction: d.Jurisdiction,
    jurisdiction: d.jurisdiction
  })));

  // 3. URL / ORIGINAL PATENT LINK AUDIT
  console.log('\n=== 3. URL / ORIGINAL PATENT LINK AUDIT ===');
  const countWithUrlUpper = await patentsCol.countDocuments({ URL: { $exists: true, $ne: '' } });
  const countWithUrlLower = await patentsCol.countDocuments({ originalPatentUrl: { $exists: true, $ne: '' } });
  const countWithUrlFieldLower = await patentsCol.countDocuments({ url: { $exists: true, $ne: '' } });
  const countWithLensId = await patentsCol.countDocuments({
    $or: [
      { 'Lens ID': { $exists: true, $ne: '' } },
      { lensId: { $exists: true, $ne: '' } }
    ]
  });

  // URL domain breakdown
  const urlDomains = await patentsCol.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    { $project: { url: { $ifNull: ['$originalPatentUrl', { $ifNull: ['$URL', '$url'] }] } } },
    { $match: { url: { $type: 'string', $regex: /^https?:\/\// } } },
    {
      $project: {
        domain: {
          $arrayElemAt: [
            { $split: [{ $arrayElemAt: [{ $split: ['$url', '://'] }, 1] }, '/'] },
            0
          ]
        }
      }
    },
    { $group: { _id: '$domain', count: { $sum: 1 } } },
    { $sort: { count: -1 } }
  ]).toArray();

  const noUrlDocs = await patentsCol.countDocuments({
    isDeleted: { $ne: true },
    $and: [
      { originalPatentUrl: { $not: { $regex: /^https?:\/\// } } },
      { URL: { $not: { $regex: /^https?:\/\// } } },
      { url: { $not: { $regex: /^https?:\/\// } } }
    ]
  });

  console.log(`With 'URL' (upper): ${countWithUrlUpper}`);
  console.log(`With 'originalPatentUrl' (lower camelCase): ${countWithUrlLower}`);
  console.log(`With 'url' (lower): ${countWithUrlFieldLower}`);
  console.log(`With 'Lens ID' / lensId: ${countWithLensId}`);
  console.log('URL Domain breakdown:', urlDomains);
  console.log(`Documents with no valid http(s) URL: ${noUrlDocs}`);

  // Sample of URLs
  const sampleUrls = await patentsCol.find({ isDeleted: { $ne: true } })
    .project({ 'Display Key': 1, displayKey: 1, URL: 1, originalPatentUrl: 1, 'Lens ID': 1, lensId: 1, Jurisdiction: 1, jurisdiction: 1 })
    .limit(10)
    .toArray();
  console.log('Sample URL documents:', sampleUrls);

  // 4. CHECK CSV VS MONGODB
  console.log('\n=== 4. CSV VS MONGODB COMPARISON ===');
  const csvPath = 'D:\\KLE CLG 5TH SEM\\mini project\\Final_PatentFind_Datasets.csv';
  if (fs.existsSync(csvPath)) {
    console.log(`CSV file found at ${csvPath}, size: ${fs.statSync(csvPath).size} bytes`);
    const fd = fs.openSync(csvPath, 'r');
    const buf = Buffer.alloc(4096);
    fs.readSync(fd, buf, 0, 4096, 0);
    fs.closeSync(fd);
    const headerLine = buf.toString('utf8').split('\n')[0];
    console.log('CSV Headers (first 4KB):');
    console.log(headerLine);
  } else {
    console.log(`CSV file not found at ${csvPath}`);
  }

  await mongoose.disconnect();
}

runAudit().catch(err => {
  console.error('Audit failed:', err);
  process.exit(1);
});
