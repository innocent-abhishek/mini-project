import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import axios from 'axios';
import { Patent } from '../../E1_DataManagement/models/Patent';
import { User } from '../../E1_DataManagement/models/User';
import { generateAccessToken } from '../../E5_PatentSearchAPI/services/authService';

dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });

const API_BASE = 'http://localhost:5000/api';

async function runBooleanSearchE2E() {
  console.log('================================================================');
  console.log('PATENTFIND: BOOLEAN QUERY END-TO-END VERIFICATION');
  console.log('================================================================\n');

  // Connect to DB and verify patent count
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI not found in environment');
  }
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB Atlas');

  const patentCount = await Patent.countDocuments();
  console.log(`Total patents in database: ${patentCount}`);
  if (patentCount !== 18158) {
    console.warn(`Warning: Expected 18,158 patents, found ${patentCount}`);
  } else {
    console.log('Database integrity verified: Exactly 18,158 records present\n');
  }

  // Obtain valid JWT token for an existing user (e.g. researcher)
  let user = await User.findOne({ email: 'researcher_e2e_dash@gmail.com' });
  if (!user) {
    user = await User.findOne({ role: 'ADMIN' });
  }
  if (!user) {
    throw new Error('No user found in database.');
  }

  const token = generateAccessToken({
    userId: user._id.toString(),
    role: user.role,
    email: user.normalizedEmail,
  });
  const cookieHeader = `accessToken=${token}`;

  const client = axios.create({
    baseURL: API_BASE,
    headers: {
      Cookie: cookieHeader,
    },
  });

  const testCases = [
    {
      name: 'TC-1: Free-Text Boolean "solar AND battery"',
      params: { q: 'solar AND battery' },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
          console.log(`   Abstract snippet: "${p.abstract?.substring(0, 100)}..."`);
        }
        return data.data.total > 0;
      },
    },
    {
      name: 'TC-2: Free-Text Boolean "solar OR wind"',
      params: { q: 'solar OR wind' },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
        }
        return data.data.total > 0;
      },
    },
    {
      name: 'TC-3: Free-Text Boolean "battery NOT lithium"',
      params: { q: 'battery NOT lithium' },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
          // Verify title/abstract doesn't have lithium
          const text = `${p.title || ''} ${p.abstract || ''}`.toLowerCase();
          const containsLithium = text.includes('lithium');
          console.log(`   Sample record contains "lithium"? ${containsLithium ? 'YES (unexpected)' : 'NO (correct)'}`);
        }
        return data.data.total > 0;
      },
    },
    {
      name: 'TC-4: Nested Boolean "(solar OR wind) AND battery"',
      params: { q: '(solar OR wind) AND battery' },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
        }
        return data.data.total > 0;
      },
    },
    {
      name: 'TC-5: Structured Builder Clauses [Title: method AND Abstract: semiconductor]',
      params: {
        booleanClauses: JSON.stringify([
          { operator: 'AND', field: 'title', term: 'method' },
          { operator: 'AND', field: 'abstract', term: 'semiconductor' },
        ]),
      },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
          console.log(`   Abstract snippet: "${p.abstract?.substring(0, 100)}..."`);
        }
        return data.data.total > 0;
      },
    },
    {
      name: 'TC-6: Structured Builder Clauses [Title: battery NOT Abstract: lithium]',
      params: {
        booleanClauses: JSON.stringify([
          { operator: 'AND', field: 'title', term: 'battery' },
          { operator: 'NOT', field: 'abstract', term: 'lithium' },
        ]),
      },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
          const text = `${p.abstract || ''}`.toLowerCase();
          const containsLithium = text.includes('lithium');
          console.log(`   Sample abstract contains "lithium"? ${containsLithium ? 'YES (unexpected)' : 'NO (correct)'}`);
        }
        return data.data.total > 0;
      },
    },
    {
      name: 'TC-7: Plain Multi-Word Fallback (no operators: "neural network")',
      params: { q: 'neural network' },
      validate: (data: any) => {
        if (!data.success) return false;
        console.log(`   Found: ${data.data.total} results`);
        if (data.data.patents.length > 0) {
          const p = data.data.patents[0];
          console.log(`   Sample: [${p.displayKey}] "${p.title?.substring(0, 70)}..."`);
        }
        return data.data.total > 0;
      },
    },
  ];

  let passed = 0;
  for (const tc of testCases) {
    console.log(`\n------------------------------------------------------------`);
    console.log(`Running ${tc.name}`);
    try {
      const res = await client.get('/patents', { params: tc.params });
      const ok = tc.validate(res.data);
      if (ok) {
        console.log(`PASSED: ${tc.name}`);
        passed++;
      } else {
        console.error(`FAILED: ${tc.name} validation failed`);
      }
    } catch (err: any) {
      console.error(`ERROR: ${tc.name} threw error:`, err?.response?.data || err.message);
    }
  }

  console.log('\n================================================================');
  console.log(`SUMMARY: ${passed}/${testCases.length} tests passed successfully.`);
  console.log('================================================================');

  await mongoose.disconnect();
}

runBooleanSearchE2E().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
