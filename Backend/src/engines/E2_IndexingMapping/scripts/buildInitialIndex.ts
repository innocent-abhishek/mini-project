import dotenv from 'dotenv';
import path from 'path';
import { connectDatabase, disconnectDatabase } from '../../E1_DataManagement/database/database';
import { searchIndexService } from '../indexService';
import { SearchIndexMeta } from '../../E1_DataManagement/models/SearchIndex';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

async function runIndexBuild() {
  console.log('================================================================');
  console.log('PATENTFIND: BUILDING PERSISTENT INVERTED INDEX');
  console.log('================================================================\n');

  await connectDatabase();
  console.log('Connected to PostgreSQL');

  // Check current status
  const existingMeta = await SearchIndexMeta.findOne({ buildStatus: 'READY' }).sort({ buildTimestamp: -1 });
  if (existingMeta && process.argv.includes('--check-only')) {
    console.log(`Existing READY index found:`);
    console.log(`   Version: ${existingMeta.indexVersion}`);
    console.log(`   Documents: ${existingMeta.documentCount}`);
    console.log(`   Terms: ${existingMeta.totalTerms}`);
    console.log(`   Built at: ${existingMeta.buildTimestamp.toISOString()}`);
    await disconnectDatabase();
    return;
  }

  console.log('Initiating inverted index build across entire patent dataset...');
  const result = await searchIndexService.buildIndex({ force: true });

  if (result.success) {
    console.log('\n================================================================');
    console.log('INDEX BUILD COMPLETED SUCCESSFULLY');
    console.log(`   Indexed Documents: ${result.documentCount}`);
    console.log(`   Unique Terms:      ${result.totalTerms}`);
    console.log(`   Build Duration:    ${(result.durationMs / 1000).toFixed(2)} seconds`);
    console.log('================================================================\n');
  } else {
    console.error('\nIndex build failed:', result.error);
  }

  await disconnectDatabase();
}

runIndexBuild().catch((err) => {
  console.error('Fatal build error:', err);
  process.exit(1);
});
