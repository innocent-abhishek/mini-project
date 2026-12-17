import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';
import { Patent } from '../models/Patent';

async function testFilterDistinct() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const raw = mongoose.connection.db!.collection('patents');

  const jLower = await raw.distinct('jurisdiction', { isDeleted: { $ne: true } });
  const jUpper = await raw.distinct('Jurisdiction', { isDeleted: { $ne: true } });

  const yLower = await raw.distinct('publicationYear', { isDeleted: { $ne: true } });
  const yUpper = await raw.distinct('Publication Year', { isDeleted: { $ne: true } });

  const sLower = await raw.distinct('legalStatus', { isDeleted: { $ne: true } });
  const sUpper = await raw.distinct('Legal Status', { isDeleted: { $ne: true } });

  console.log('jurisdiction distinct (lower):', jLower);
  console.log('Jurisdiction distinct (upper):', jUpper);

  console.log('publicationYear distinct (lower):', yLower);
  console.log('Publication Year distinct (upper):', yUpper.slice(0, 10));

  console.log('legalStatus distinct (lower):', sLower);
  console.log('Legal Status distinct (upper):', sUpper);

  await mongoose.disconnect();
}

testFilterDistinct().catch(console.error);
