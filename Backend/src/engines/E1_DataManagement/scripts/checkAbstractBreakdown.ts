import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function checkAbstractBreakdown() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('No MONGODB_URI');
  await mongoose.connect(uri);

  const raw = mongoose.connection.db!.collection('patents');
  const total = await raw.countDocuments();

  const missingField = await raw.countDocuments({ Abstract: { $exists: false } });
  const isNull = await raw.countDocuments({ Abstract: null });
  const isEmptyString = await raw.countDocuments({ Abstract: '' });
  const isWhitespaceOnly = await raw.countDocuments({
    Abstract: { $type: 'string', $regex: /^\s+$/ }
  });
  const hasText = await raw.countDocuments({
    Abstract: { $type: 'string', $regex: /\S/ }
  });

  console.log('=== EXACT ABSTRACT BREAKDOWN ===');
  console.log('Total documents:', total);
  console.log('Missing Abstract field:', missingField);
  console.log('Abstract is null:', isNull);
  console.log('Abstract is empty string (""):', isEmptyString);
  console.log('Abstract is whitespace-only:', isWhitespaceOnly);
  console.log('Abstract contains valid text (non-empty):', hasText);

  // Check Unicode / special characters
  const withSpecialChars = await raw.countDocuments({
    Abstract: { $regex: /[^\x00-\x7F]/ }
  });
  console.log('Abstracts containing non-ASCII / Unicode special characters:', withSpecialChars);

  // Check longest abstract length
  const longest = await raw.aggregate([
    { $match: { Abstract: { $type: 'string' } } },
    { $project: { len: { $strLenCP: '$Abstract' }, Title: 1, 'Display Key': 1 } },
    { $sort: { len: -1 } },
    { $limit: 3 }
  ]).toArray();
  console.log('Longest abstracts:', longest);

  // Check shortest non-empty abstracts
  const shortest = await raw.aggregate([
    { $match: { Abstract: { $type: 'string', $regex: /\S/ } } },
    { $project: { len: { $strLenCP: '$Abstract' }, Title: 1, 'Display Key': 1, Abstract: 1 } },
    { $sort: { len: 1 } },
    { $limit: 3 }
  ]).toArray();
  console.log('Shortest non-empty abstracts:', shortest);

  await mongoose.disconnect();
}

checkAbstractBreakdown().catch(console.error);
