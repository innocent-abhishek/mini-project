import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function runAudit() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MONGODB_URI not found in env');
    process.exit(1);
  }

  await mongoose.connect(uri, { dbName: 'patentfind' });
  const db = mongoose.connection.db;
  if (!db) throw new Error('Database connection failed');

  const patentsCol = db.collection('patents');

  console.log('=== PART 1: QUERYING SPECIFIC SCREENSHOT ID ===');
  const targetIdStr = '6aec18b94e179520bb6e6a2e';
  const targetIdObj = mongoose.Types.ObjectId.isValid(targetIdStr) ? new mongoose.Types.ObjectId(targetIdStr) : null;
  
  const exactMatchById = targetIdObj ? await patentsCol.findOne({ _id: targetIdObj }) : null;
  const matchByStringId = await patentsCol.findOne({ _id: targetIdStr as any });
  console.log(`Query for exact ID "${targetIdStr}":`, exactMatchById || matchByStringId || 'NOT FOUND');

  // Also search for any document with _id string representation containing 6aec18b9
  const allPatentsCursor = patentsCol.find({}, { projection: { _id: 1, Title: 1, title: 1, 'Display Key': 1, 'Lens ID': 1, createdAt: 1, isDeleted: 1 } });
  
  let totalDocs = 0;
  let matchingPrefixDocs: any[] = [];
  let testRecordCandidates: any[] = [];
  
  // Known test title keywords from scripts
  const testPatterns = [
    /Perovskite/i,
    /Neuromorphic/i,
    /Swarm Robotics/i,
    /CRISPR Enzyme/i,
    /Quantum Key Distribution/i,
    /Solid-State Battery Electrolyte Matrix/i,
    /Test Patent/i,
    /Sample Patent/i,
    /Mock/i,
    /099-111-222-333/i,
    /100-200-300-400/i,
    /SF-/i,
    /EF-/i
  ];

  console.log('\n=== PART 2: SCANNING ALL DOCUMENTS IN PATENTS COLLECTION ===');
  while (await allPatentsCursor.hasNext()) {
    const doc = await allPatentsCursor.next();
    if (!doc) continue;
    totalDocs++;

    const idStr = doc._id.toString();
    if (idStr.startsWith('6aec18')) {
      matchingPrefixDocs.push(doc);
    }

    const titleStr = doc.Title || doc.title || '';
    const lensIdStr = doc['Lens ID'] || doc.lensId || '';
    const displayKey = doc['Display Key'] || doc.displayKey || '';

    let isSuspectedTest = false;
    let reason = '';

    for (const pat of testPatterns) {
      if (pat.test(titleStr)) {
        isSuspectedTest = true;
        reason = `Title matched ${pat}`;
        break;
      }
      if (pat.test(lensIdStr)) {
        isSuspectedTest = true;
        reason = `Lens ID matched ${pat}`;
        break;
      }
    }

    // Check if title ends with 6-digit run ID (e.g. 737161, or other digits)
    if (/\d{6}$/.test(titleStr.trim())) {
      isSuspectedTest = true;
      reason = `Title ends with 6-digit run ID: ${titleStr}`;
    }

    if (isSuspectedTest) {
      testRecordCandidates.push({ doc, reason });
    }
  }

  console.log(`Total documents in collection: ${totalDocs}`);
  console.log(`Documents with ID starting with "6aec18": ${matchingPrefixDocs.length}`);
  matchingPrefixDocs.forEach((d) => {
    console.log(` - ID: ${d._id} | Title: ${d.Title || d.title} | Key: ${d['Display Key']} | Created: ${d.createdAt} | isDeleted: ${d.isDeleted}`);
  });

  console.log(`\nSuspected test records found: ${testRecordCandidates.length}`);
  testRecordCandidates.forEach((c) => {
    console.log(` - ID: ${c.doc._id} | Reason: ${c.reason} | Title: ${c.doc.Title || c.doc.title} | isDeleted: ${c.doc.isDeleted}`);
  });

  await mongoose.disconnect();
}

runAudit().catch(console.error);
