import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import axios from 'axios';

async function auditUrls() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const col = mongoose.connection.db!.collection('patents');

  const googleDocs = await col.find({
    $or: [
      { originalPatentUrl: { $regex: /google/i } },
      { URL: { $regex: /google/i } }
    ]
  }).toArray();

  console.log('=== GOOGLE PATENTS DOCUMENTS ===');
  console.log('Count:', googleDocs.length);
  googleDocs.forEach((d, i) => {
    console.log(`Doc ${i + 1}:`, {
      _id: d._id,
      title: d.title || d.Title,
      jurisdiction: d.jurisdiction || d.Jurisdiction,
      displayKey: d.displayKey || d['Display Key'],
      originalPatentUrl: d.originalPatentUrl,
      URL: d.URL,
      isDeleted: d.isDeleted
    });
  });

  // Let's test a sample Lens URL and Google URL
  console.log('\n=== TESTING SAMPLE URL RESOLUTION ===');
  const sampleLensDoc = await col.findOne({ URL: { $regex: /^https:\/\/lens\.org\// } });
  if (sampleLensDoc) {
    console.log('Sample Lens URL:', sampleLensDoc.URL);
    try {
      const res = await axios.head(sampleLensDoc.URL, { timeout: 5000 });
      console.log('Lens URL status:', res.status);
    } catch (e: any) {
      console.log('Lens URL check error/status:', e.response?.status || e.message);
    }
  }

  // Check the example failing and working URLs mentioned in the prompt
  // Failing: https://patents.google.com/patent/IN202441012345A/en
  // Working: https://patents.google.com/patent/WO2025012345A1/en
  const testUrls = [
    'https://patents.google.com/patent/IN202441012345A/en',
    'https://patents.google.com/patent/WO2025012345A1/en'
  ];

  for (const u of testUrls) {
    try {
      const res = await axios.get(u, { timeout: 5000, validateStatus: () => true });
      console.log(`HTTP ${res.status} for ${u}`);
    } catch (e: any) {
      console.log(`Error testing ${u}:`, e.message);
    }
  }

  // Check how many documents have lensId and can generate a Lens URL if URL is missing
  const lensWithNoUrl = await col.countDocuments({
    $and: [
      {
        $or: [
          { 'Lens ID': { $exists: true, $regex: /\S/ } },
          { lensId: { $exists: true, $regex: /\S/ } }
        ]
      },
      {
        $or: [
          { URL: { $exists: false } },
          { URL: null },
          { URL: '' }
        ]
      },
      {
        $or: [
          { originalPatentUrl: { $exists: false } },
          { originalPatentUrl: null },
          { originalPatentUrl: '' }
        ]
      }
    ]
  });
  console.log('\nDocuments with Lens ID but no URL:', lensWithNoUrl);

  const sampleLensNoUrl = await col.find({
    $and: [
      {
        $or: [
          { 'Lens ID': { $exists: true, $regex: /\S/ } },
          { lensId: { $exists: true, $regex: /\S/ } }
        ]
      },
      {
        $or: [
          { URL: { $exists: false } },
          { URL: null },
          { URL: '' }
        ]
      }
    ]
  }).limit(5).toArray();

  console.log('Sample documents with Lens ID but no URL:', sampleLensNoUrl.map(d => ({
    _id: d._id,
    'Lens ID': d['Lens ID'],
    lensId: d.lensId,
    displayKey: d['Display Key'] || d.displayKey,
    URL: d.URL,
    originalPatentUrl: d.originalPatentUrl
  })));

  await mongoose.disconnect();
}

auditUrls().catch(console.error);
