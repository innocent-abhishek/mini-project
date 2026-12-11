import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function run() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const col = mongoose.connection.db!.collection('patents');

  const id1 = '6aec18b94e179520bb6e6a2e';
  const id2 = '6aec18ca4e179520bb6e6a2e';

  const d1 = await col.findOne({ _id: new mongoose.Types.ObjectId(id1) });
  const d2 = await col.findOne({ _id: new mongoose.Types.ObjectId(id2) });

  console.log(`Document for ${id1}:`, d1 ? 'EXISTS' : 'DOES NOT EXIST');
  if (d1) console.log(JSON.stringify(d1, null, 2));

  console.log(`Document for ${id2}:`, d2 ? 'EXISTS' : 'DOES NOT EXIST');
  if (d2) {
    console.log('Keys of d2:', Object.keys(d2));
    console.log('Title:', d2.title || d2.Title);
    console.log('abstract (lower):', JSON.stringify(d2.abstract));
    console.log('Abstract (upper):', JSON.stringify(d2.Abstract));
    console.log('ABSTRACT (all caps):', JSON.stringify(d2.ABSTRACT));
    console.log('Full document:');
    console.log(JSON.stringify(d2, null, 2));
  }

  await mongoose.disconnect();
}
run().catch(console.error);
