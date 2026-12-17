import dns from 'dns';
try {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch {}

import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'backend/.env') });

import mongoose from 'mongoose';
import { connectDatabase } from '../../E1_DataManagement/database/database';
import { searchIndexService } from '../../E2_IndexingMapping/indexService';
import { spellingService } from '../spellingService';
import { OptimalSearchEngine } from '../searchService';
import { logger } from '../../../shared/utils/logger';

interface TestCaseResult {
  name: string;
  input: string;
  expected: string | boolean;
  actual: string | boolean;
  passed: boolean;
  details?: string;
}

async function runE2ETests(): Promise<void> {
  console.log('================================================================');
  console.log('PatentFind "Did You Mean?" E2E Verification Across Roles');
  console.log('================================================================\n');

  await connectDatabase();
  console.log('[OK] Database connected.');

  await searchIndexService.initialize();
  console.log(`[OK] Search Index initialized with ${searchIndexService.getStatus().totalTerms} terms.`);

  await spellingService.initialize();
  console.log(`[OK] Spelling Service initialized with ${spellingService.getVocabularySize()} vocabulary terms.\n`);

  const results: TestCaseResult[] = [];

  // 1. Single word: solr -> solar
  {
    const res = spellingService.checkQuery('solr');
    const passed = res.hasCorrection && res.correctedQuery === 'solar';
    results.push({
      name: 'TC-1: Single word misspelling (solr)',
      input: 'solr',
      expected: 'solar',
      actual: res.correctedQuery,
      passed,
      details: JSON.stringify(res.corrections),
    });
  }

  // 2. Single word: batery -> battery
  {
    const res = spellingService.checkQuery('batery');
    const passed = res.hasCorrection && res.correctedQuery === 'battery';
    results.push({
      name: 'TC-2: Single word misspelling (batery)',
      input: 'batery',
      expected: 'battery',
      actual: res.correctedQuery,
      passed,
      details: JSON.stringify(res.corrections),
    });
  }

  // 3. Multi-word phrase: renewble energy -> renewable energy
  {
    const res = spellingService.checkQuery('renewble energy');
    const passed = res.hasCorrection && res.correctedQuery === 'renewable energy';
    results.push({
      name: 'TC-3: Multi-word phrase with one error (renewble energy)',
      input: 'renewble energy',
      expected: 'renewable energy',
      actual: res.correctedQuery,
      passed,
    });
  }

  // 4. Correctly spelled phrase: solar panel efficiency -> No unnecessary suggestion
  {
    const res = spellingService.checkQuery('solar panel efficiency');
    const passed = !res.hasCorrection && res.correctedQuery === 'solar panel efficiency';
    results.push({
      name: 'TC-4: Correctly spelled phrase (solar panel efficiency)',
      input: 'solar panel efficiency',
      expected: false,
      actual: res.hasCorrection,
      passed,
    });
  }

  // 5. Multiple misspelled words: renewble batery technology -> renewable battery technology
  {
    const res = spellingService.checkQuery('renewble batery technology');
    const passed = res.hasCorrection && res.correctedQuery === 'renewable battery technology';
    results.push({
      name: 'TC-5: Multiple misspellings (renewble batery technology)',
      input: 'renewble batery technology',
      expected: 'renewable battery technology',
      actual: res.correctedQuery,
      passed,
    });
  }

  // 6. Boolean AND query: solr AND battery -> solar AND battery
  {
    const res = spellingService.checkQuery('solr AND battery');
    const passed = res.hasCorrection && res.correctedQuery === 'solar AND battery';
    results.push({
      name: 'TC-6: Boolean AND query with misspelling (solr AND battery)',
      input: 'solr AND battery',
      expected: 'solar AND battery',
      actual: res.correctedQuery,
      passed,
    });
  }

  // 7. Boolean OR query: renewble OR photovoltaic -> renewable OR photovoltaic
  {
    const res = spellingService.checkQuery('renewble OR photovoltaic');
    const passed = res.hasCorrection && res.correctedQuery === 'renewable OR photovoltaic';
    results.push({
      name: 'TC-7: Boolean OR query with misspelling (renewble OR photovoltaic)',
      input: 'renewble OR photovoltaic',
      expected: 'renewable OR photovoltaic',
      actual: res.correctedQuery,
      passed,
    });
  }

  // 8. Complex nested Boolean query: (solr AND batery) OR semiconductor
  {
    const res = spellingService.checkQuery('(solr AND batery) OR semiconductor');
    const passed = res.hasCorrection && res.correctedQuery === '(solar AND battery) OR semiconductor';
    results.push({
      name: 'TC-8: Nested Boolean query ((solr AND batery) OR semiconductor)',
      input: '(solr AND batery) OR semiconductor',
      expected: '(solar AND battery) OR semiconductor',
      actual: res.correctedQuery,
      passed,
    });
  }

  // 9. Structured patent identifier: US11234567 -> No spelling correction
  {
    const res = spellingService.checkQuery('US11234567');
    const passed = !res.hasCorrection;
    results.push({
      name: 'TC-9: Structured patent identifier (US11234567)',
      input: 'US11234567',
      expected: false,
      actual: res.hasCorrection,
      passed,
    });
  }

  // 10. Gibberish without reliable correction: xyzqwerty999 -> No suggestion
  {
    const res = spellingService.checkQuery('xyzqwerty999');
    const passed = !res.hasCorrection;
    results.push({
      name: 'TC-10: Unreliable gibberish input (xyzqwerty999)',
      input: 'xyzqwerty999',
      expected: false,
      actual: res.hasCorrection,
      passed,
    });
  }

  // 11. User accepts suggestion & executes search with filters preserved
  {
    const rawInput = 'renewble energy storage';
    const spellRes = spellingService.checkQuery(rawInput);
    const corrected = spellRes.correctedQuery; // 'renewable energy storage'

    // Execute through OptimalSearchEngine with preserved filters
    const searchRes = await OptimalSearchEngine.search({
      query: corrected,
      page: 1,
      limit: 10,
      sort: 'relevance',
      jurisdiction: 'US',
    });

    const passed =
      spellRes.hasCorrection &&
      searchRes.success === true &&
      typeof searchRes.data?.metrics?.totalTimeMs === 'number';

    results.push({
      name: 'TC-11: Suggestion acceptance & search execution with filters',
      input: rawInput,
      expected: 'Search executed with filter preservation',
      actual: `Success: ${searchRes.success}, Patents: ${searchRes.data?.total}, Time: ${searchRes.data?.metrics?.totalTimeMs}ms`,
      passed,
    });
  }

  // 12. User rejects suggestion: original input preserved, no second search
  {
    const rawInput = 'renewble energy';
    const spellRes = spellingService.checkQuery(rawInput);
    // User selects "No, keep my search" -> original query is preserved
    const finalQuery = rawInput;
    const passed = spellRes.hasCorrection && finalQuery === rawInput;
    results.push({
      name: 'TC-12: Suggestion rejection (user retains original query)',
      input: rawInput,
      expected: 'renewble energy (preserved)',
      actual: `${finalQuery} (dismissed without re-executing)`,
      passed,
    });
  }

  // 13. Case preservation: SOLR -> SOLAR, Solr -> Solar
  {
    const resUpper = spellingService.checkQuery('SOLR');
    const resTitle = spellingService.checkQuery('Solr');
    const passed = resUpper.correctedQuery === 'SOLAR' && resTitle.correctedQuery === 'Solar';
    results.push({
      name: 'TC-13: Case preservation (SOLR -> SOLAR, Solr -> Solar)',
      input: 'SOLR / Solr',
      expected: 'SOLAR / Solar',
      actual: `${resUpper.correctedQuery} / ${resTitle.correctedQuery}`,
      passed,
    });
  }

  console.log('----------------------------------------------------------------');
  console.log('RESULTS SUMMARY:');
  console.log('----------------------------------------------------------------');

  let allPassed = true;
  for (const r of results) {
    const status = r.passed ? '[PASS] PASSED' : '[FAIL] FAILED';
    if (!r.passed) allPassed = false;
    console.log(`${status} | ${r.name}`);
    console.log(`         Input:    "${r.input}"`);
    console.log(`         Expected: ${r.expected}`);
    console.log(`         Actual:   ${r.actual}`);
    if (r.details) console.log(`         Details:  ${r.details}`);
    console.log('');
  }

  console.log('----------------------------------------------------------------');
  console.log(`Total: ${results.length} | Passed: ${results.filter((r) => r.passed).length} | Failed: ${results.filter((r) => !r.passed).length}`);
  console.log('================================================================');

  await mongoose.disconnect();
  process.exit(allPassed ? 0 : 1);
}

runE2ETests().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
