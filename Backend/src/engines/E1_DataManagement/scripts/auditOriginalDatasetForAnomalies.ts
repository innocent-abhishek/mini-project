import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

async function checkOriginals() {
  await mongoose.connect(process.env.MONGODB_URI!, { dbName: 'patentfind' });
  const col = mongoose.connection.db!.collection('patents');

  const testApplicants = [
    'SolidEnergy Corp',
    'AeroRobotics Europe NV',
    'GenomeWorks Therapeutics Inc',
    'SolarTech Innovations Pvt Ltd',
    'Synapse Microsystems LLC',
    'Quantum Dynamics Labs LLC'
  ];

  const applicantMatches = await col.find({
    $or: testApplicants.map(app => ({
      $or: [
        { Applicants: { $regex: app, $options: 'i' } },
        { applicants: { $regex: app, $options: 'i' } }
      ]
    }))
  }).toArray();

  console.log(`Documents matching test applicants: ${applicantMatches.length}`);
  applicantMatches.forEach(d => {
    console.log(` - ID: ${d._id} | Title: ${d.Title || d.title} | Has createdAt: ${!!d.createdAt}`);
  });

  const googlePatentUrls = await col.find({
    $or: [
      { URL: { $regex: 'patents\\.google\\.com', $options: 'i' } },
      { originalPatentUrl: { $regex: 'patents\\.google\\.com', $options: 'i' } }
    ]
  }).toArray();

  console.log(`\nDocuments with Google Patents URL: ${googlePatentUrls.length}`);
  googlePatentUrls.forEach(d => {
    console.log(` - ID: ${d._id} | Title: ${d.Title || d.title} | Has createdAt: ${!!d.createdAt}`);
  });

  await mongoose.disconnect();
}

checkOriginals().catch(console.error);
