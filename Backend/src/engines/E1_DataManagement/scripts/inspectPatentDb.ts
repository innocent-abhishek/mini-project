import dotenv from 'dotenv';
dotenv.config();
import mongoose from 'mongoose';

async function check() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('No MONGODB_URI');
    return;
  }
  console.log('Connecting to MongoDB...');
  await mongoose.connect(uri);
  const adminDb = mongoose.connection.db!.admin();
  const dbs = await adminDb.listDatabases();
  console.log('Databases:', dbs.databases.map(d => ({ name: d.name, size: d.sizeOnDisk })));

  for (const d of dbs.databases) {
    if (['admin', 'local', 'config'].includes(d.name)) continue;
    const db = (mongoose.connection as any).client.db(d.name);
    const cols = await db.listCollections().toArray();
    console.log(`\n--- Database: ${d.name} ---`);
    for (const c of cols) {
      const count = await db.collection(c.name).countDocuments();
      console.log(`  Collection: ${c.name} (${count} documents)`);
      if (c.name.toLowerCase().includes('patent') || count > 50) {
        const sample = await db.collection(c.name).findOne();
        console.log(`  Sample Document Keys in ${c.name}:`, Object.keys(sample || {}));
        console.log(`  Sample Document:`, JSON.stringify(sample, null, 2));
      }
    }
  }

  await mongoose.disconnect();
}

check().catch(console.error);
