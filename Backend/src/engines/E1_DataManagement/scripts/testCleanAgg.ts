import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function testStats() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const col = mongoose.connection.db!.collection('patents');

  const jAgg = await col.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    {
      $project: {
        j: { $trim: { input: { $ifNull: ['$jurisdiction', '$Jurisdiction'] } } },
      },
    },
    {
      $match: {
        j: {
          $type: 'string',
          $regex: /^[A-Za-z]{2,4}$/,
        },
      },
    },
    {
      $group: {
        _id: { $toUpper: '$j' },
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
    { $limit: 5 },
  ]).toArray();

  console.log('Clean Top Jurisdictions Aggregation:', jAgg);

  const statusAgg = await col.aggregate([
    { $match: { isDeleted: { $ne: true } } },
    {
      $project: {
        s: { $trim: { input: { $ifNull: ['$legalStatus', '$Legal Status'] } } },
      },
    },
    {
      $match: {
        s: {
          $type: 'string',
          $regex: /^[A-Za-z\s_-]{2,20}$/,
        },
      },
    },
    {
      $group: {
        _id: { $toUpper: '$s' },
        count: { $sum: 1 },
      },
    },
    { $sort: { count: -1 } },
    { $limit: 5 },
  ]).toArray();

  console.log('Clean Legal Status Aggregation:', statusAgg);

  await mongoose.disconnect();
}

testStats().catch(console.error);
