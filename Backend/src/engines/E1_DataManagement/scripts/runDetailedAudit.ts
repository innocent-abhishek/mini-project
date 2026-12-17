import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function runDetailedAudit() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI not set');

  await mongoose.connect(uri, { dbName: 'patentfind' });
  const db = mongoose.connection.db;
  if (!db) throw new Error('DB not found');

  const patentsCol = db.collection('patents');

  // Total count
  const totalCount = await patentsCol.countDocuments();
  console.log(`Total documents in 'patents' collection: ${totalCount}`);

  // Check documents that have 'createdAt' field
  // Often raw CSV imports don't have Mongoose timestamps (createdAt/updatedAt) unless inserted through Mongoose!
  const withCreatedAt = await patentsCol.countDocuments({ createdAt: { $exists: true } });
  const withoutCreatedAt = await patentsCol.countDocuments({ createdAt: { $exists: false } });
  console.log(`Documents with createdAt: ${withCreatedAt}`);
  console.log(`Documents without createdAt: ${withoutCreatedAt}`);

  // Fetch all documents with createdAt to see what they are
  const docsWithCreatedAt = await patentsCol.find({ createdAt: { $exists: true } }).toArray();
  console.log(`\nDetailed breakdown of documents with createdAt (${docsWithCreatedAt.length}):`);
  docsWithCreatedAt.forEach((d) => {
    console.log(` - ID: ${d._id} | Title: ${d.Title || d.title} | Created: ${d.createdAt} | isDeleted: ${d.isDeleted} | Key: ${d['Display Key'] || d.displayKey}`);
  });

  // Check if there are any documents with lowercase 'title' instead of PascalCase 'Title'
  const withLowercaseTitle = await patentsCol.find({ title: { $exists: true, $ne: null } }).toArray();
  console.log(`\nDocuments with lowercase 'title' (${withLowercaseTitle.length}):`);
  withLowercaseTitle.forEach((d) => {
    console.log(` - ID: ${d._id} | title: ${d.title} | Title: ${d.Title}`);
  });

  // Check for any other documents where Title matches runId pattern \d{6}
  const withRunIdInTitle = await patentsCol.find({
    $or: [
      { Title: { $regex: /\d{6}$/ } },
      { title: { $regex: /\d{6}$/ } },
      { Title: { $regex: /Alpha|Beta|Gamma|Delta|Epsilon|Quantum Computing Error/i } },
      { title: { $regex: /Alpha|Beta|Gamma|Delta|Epsilon|Quantum Computing Error/i } },
    ]
  }).toArray();
  console.log(`\nDocuments with runId or test names in title (${withRunIdInTitle.length}):`);
  withRunIdInTitle.forEach((d) => {
    console.log(` - ID: ${d._id} | Title: ${d.Title || d.title}`);
  });

  // Check if any document has lensId starting with LENS- or 099-111-222-333
  const withTestLensId = await patentsCol.find({
    $or: [
      { 'Lens ID': { $regex: /099-111-222-333|100-200-300-400|LENS-/i } },
      { lensId: { $regex: /099-111-222-333|100-200-300-400|LENS-/i } }
    ]
  }).toArray();
  console.log(`\nDocuments with test Lens ID pattern (${withTestLensId.length}):`);
  withTestLensId.forEach((d) => {
    console.log(` - ID: ${d._id} | Lens ID: ${d['Lens ID'] || d.lensId} | Title: ${d.Title || d.title}`);
  });

  await mongoose.disconnect();
}

runDetailedAudit().catch(console.error);
