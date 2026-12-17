import mongoose from 'mongoose';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const CONFIRMED_TEST_IDS = [
  // Batch 686926 (Flexible Date support tests)
  '6aec08fe92f66adebc1bdeb3',
  '6aec08fe92f66adebc1bdeb4',
  '6aec08fe92f66adebc1bdeb5',
  '6aec08fe92f66adebc1bdeb6',
  '6aec08fe92f66adebc1bdeb7',

  // Batch 789240 (Admin Patent Management E2E tests)
  '6aec095d92f66adebc1bdf14',
  '6aec095e92f66adebc1bdf1f',
  '6aec095e92f66adebc1bdf20',
  '6aec095e92f66adebc1bdf21',
  '6aec095e92f66adebc1bdf22',
  '6aec095e92f66adebc1bdf23',

  // Batch 714454 (Flexible Date support tests)
  '6aec18b94e179520bb6e6a05',
  '6aec18b94e179520bb6e6a06',
  '6aec18b94e179520bb6e6a07',
  '6aec18b94e179520bb6e6a08',
  '6aec18b94e179520bb6e6a09',

  // Batch 737161 (Admin Patent Management E2E tests)
  '6aec18c94e179520bb6e6a20',
  '6aec18ca4e179520bb6e6a2b',
  '6aec18ca4e179520bb6e6a2c',
  '6aec18ca4e179520bb6e6a2d',
  '6aec18ca4e179520bb6e6a2e',
  '6aec18ca4e179520bb6e6a2f'
];

async function backupAndDelete() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI not found');

  await mongoose.connect(uri, { dbName: 'patentfind' });
  const col = mongoose.connection.db!.collection('patents');

  console.log(`Starting backup of ${CONFIRMED_TEST_IDS.length} test records...`);
  const objectIds = CONFIRMED_TEST_IDS.map(id => new mongoose.Types.ObjectId(id));

  const testDocs = await col.find({ _id: { $in: objectIds } }).toArray();
  console.log(`Found ${testDocs.length} matching documents in database.`);

  if (testDocs.length !== CONFIRMED_TEST_IDS.length) {
    throw new Error(`Mismatch! Expected ${CONFIRMED_TEST_IDS.length} docs, found ${testDocs.length}`);
  }

  // Backup to file
  const backupPath = path.resolve(__dirname, 'backup_test_records_22.json');
  fs.writeFileSync(backupPath, JSON.stringify(testDocs, null, 2), 'utf-8');
  console.log(`[OK] Backup successfully saved to ${backupPath} (${fs.statSync(backupPath).size} bytes)`);

  // Count total before deletion
  const totalBefore = await col.countDocuments();
  console.log(`Total documents before deletion: ${totalBefore}`);

  // Perform targeted deletion
  const deleteResult = await col.deleteMany({ _id: { $in: objectIds } });
  console.log(`[OK] Deletion executed. Deleted count: ${deleteResult.deletedCount}`);

  // Count total after deletion
  const totalAfter = await col.countDocuments();
  console.log(`Total documents after deletion: ${totalAfter} (Expected: ${totalBefore - CONFIRMED_TEST_IDS.length})`);

  // Verify none of the test IDs remain
  const remainingCheck = await col.countDocuments({ _id: { $in: objectIds } });
  console.log(`Remaining test records in collection: ${remainingCheck}`);

  await mongoose.disconnect();
}

backupAndDelete().catch(console.error);
