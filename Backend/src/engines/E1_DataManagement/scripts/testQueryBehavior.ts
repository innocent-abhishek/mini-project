import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { Patent } from '../models/Patent';

async function testQuery() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const countWithFalse = await Patent.countDocuments({ isDeleted: false });
  const countWithNeTrue = await Patent.countDocuments({ isDeleted: { $ne: true } });
  const rawCountWithFalse = await mongoose.connection.db!.collection('patents').countDocuments({ isDeleted: false });
  const rawCountWithNeTrue = await mongoose.connection.db!.collection('patents').countDocuments({ isDeleted: { $ne: true } });

  console.log('Mongoose Patent.countDocuments({ isDeleted: false }):', countWithFalse);
  console.log('Mongoose Patent.countDocuments({ isDeleted: { $ne: true } }):', countWithNeTrue);
  console.log('Raw collection countDocuments({ isDeleted: false }):', rawCountWithFalse);
  console.log('Raw collection countDocuments({ isDeleted: { $ne: true } }):', rawCountWithNeTrue);

  // Check what listPatents actually returns
  const sampleList = await Patent.find({ isDeleted: { $ne: true } }).limit(5).lean();
  console.log('\nSample from Patent.find({ isDeleted: { $ne: true } }):');
  sampleList.forEach((p: any, i) => {
    console.log(`Doc ${i + 1}:`, {
      _id: p._id,
      title: p.title,
      Title: p.Title,
      abstract: p.abstract ? 'EXISTS' : undefined,
      Abstract: p.Abstract ? `EXISTS (length: ${p.Abstract.length})` : undefined,
      displayKey: p.displayKey,
      'Display Key': p['Display Key'],
    });
  });

  await mongoose.disconnect();
}

testQuery().catch(console.error);
