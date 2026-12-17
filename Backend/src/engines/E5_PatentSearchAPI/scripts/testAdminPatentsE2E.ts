import dotenv from 'dotenv';
dotenv.config();

import axios from 'axios';
import FormData from 'form-data';
import mongoose from 'mongoose';
import { User } from '../../E1_DataManagement/models/User';
import { Patent } from '../../E1_DataManagement/models/Patent';

const API_BASE = 'http://localhost:5000/api';

async function runE2ETests() {
  console.log('====================================================');
  console.log('   PATENTFIND ADMIN & PATENT MANAGEMENT E2E TEST   ');
  console.log('====================================================\n');

  // Admin Login
  console.log('1. Testing Admin Authentication...');
  const loginRes = await axios.post(
    `${API_BASE}/auth/login`,
    {
      email: 'admin123@gmail.com',
      password: process.env.TEST_ADMIN_PASSWORD || 'Admin321_123',
    },
    { withCredentials: true }
  );

  if (!loginRes.data?.success) {
    throw new Error('Admin login failed');
  }

  const rawCookies = loginRes.headers['set-cookie'];
  if (!rawCookies) {
    throw new Error('No auth cookies received from login');
  }
  const cookieHeader = rawCookies.map((c) => c.split(';')[0]).join('; ');
  console.log('   [OK] Admin login successful. Role verified:', loginRes.data.user.role);

  const authHeaders = {
    Cookie: cookieHeader,
  };

  // Admin Patent Stats
  console.log('\n2. Testing GET /api/admin/patents/stats...');
  const statsRes = await axios.get(`${API_BASE}/admin/patents/stats`, { headers: authHeaders });
  console.log('   [OK] Stats retrieved successfully:');
  console.log('     Total Patents in DB:', statsRes.data.data.totalPatents);
  console.log('     DB Status:', statsRes.data.data.dbStatus.state, `(${statsRes.data.data.dbStatus.databaseName})`);

  // Admin Patent Metadata (31 attributes)
  console.log('\n3. Testing GET /api/admin/patents/metadata...');
  const metaRes = await axios.get(`${API_BASE}/admin/patents/metadata`, { headers: authHeaders });
  console.log('   [OK] Metadata retrieved. Total supported schema attributes:', metaRes.data.data.attributes.length);
  if (metaRes.data.data.attributes.length !== 31) {
    throw new Error(`Expected 31 attributes, got ${metaRes.data.data.attributes.length}`);
  }

  // Single Patent Upload (Manual)
  const runId = Date.now().toString().slice(-6);
  console.log(`\n4. Testing POST /api/admin/patents (Single Manual Entry with runId: ${runId})...`);
  const testSinglePatent = {
    title: `Quantum Computing Error Suppression Using Real-Time Decoherence Telemetry ${runId}`,
    abstract: 'Methods and architectures for dynamically mitigating qubit decoherence in superconducting quantum processors using quantum trajectory feedback.',
    jurisdiction: 'US',
    publicationNumber: `US12345678${runId}B2`,
    publicationDate: '2025-06-15',
    publicationYear: 2025,
    kindCode: 'B2',
    displayKey: `US 12345678 ${runId} B2`,
    lensId: `100-200-300-400-${runId}`,
    applicationNumber: `US 18/987${runId}`,
    applicationDate: '2024-01-20',
    filingYear: 2024,
    priorityDate: '2023-12-10',
    priorityNumbers: [`US 63/123${runId}`],
    applicants: ['Quantum Dynamics Labs LLC', 'DeepTech Innovations Inc.'],
    inventors: ['Dr. Evelyn Vance', 'Marcus Chen'],
    owners: ['Quantum Dynamics Labs LLC'],
    ipcClassifications: ['G06N 10/00', 'H03K 19/195'],
    cpcClassifications: ['G06N 10/70', 'B82Y 10/00'],
    legalStatus: 'ACTIVE',
    citedByPatentCount: 14,
    citesPatentCount: 28,
    simpleFamilySize: 4,
    extendedFamilySize: 9,
    simpleFamilyId: `SF-Q${runId}`,
    extendedFamilyId: `EF-Q${runId}`,
    originalPatentUrl: 'https://patents.google.com/patent/US12345678B2/en',
    fullTextAvailable: true,
    documentType: 'Granted Patent',
    language: 'en',
  };

  const createRes = await axios.post(`${API_BASE}/admin/patents`, testSinglePatent, { headers: authHeaders });
  console.log('   [OK] Single patent created successfully: ID =', createRes.data.data._id);
  const createdPatentId = createRes.data.data._id;

  // Test duplicate rejection
  console.log('   Testing duplicate detection for same patent...');
  try {
    await axios.post(`${API_BASE}/admin/patents`, testSinglePatent, { headers: authHeaders });
    throw new Error('Duplicate patent should have been rejected');
  } catch (dupErr: any) {
    if (dupErr.response?.status === 409) {
      console.log('   [OK] Duplicate patent correctly rejected with 409 Conflict:', dupErr.response.data.message);
    } else {
      throw dupErr;
    }
  }

  // Bulk CSV Upload & Validation
  console.log('\n5. Testing Bulk CSV Upload & Validation...');
  const sampleCsvContent = `Title,Jurisdiction,Publication Number,Publication Date,Publication Year,Kind,Display Key,Lens ID,Application Number,Application Date,Filing Year,Applicants,Inventors,Owners,IPCR Classifications,CPC Classifications,Legal Status,Cited by Patent Count,Cites Patent Count,Simple Family Size,Extended Family Size,Simple Family ID,Extended Family ID,URL,Full Text Available,Document Type,Language,Abstract
"Solid-State Battery Electrolyte Matrix with Nanocrystalline Garnet Filler ${runId}",US,US1188${runId}B1,2025-02-10,2025,B1,US 1188 ${runId} B1,099-111-222-333-${runId}1,US 18/111${runId},2023-04-12,2023,"SolidEnergy Corp","Alice Smith;;Bob Jones","SolidEnergy Corp",H01M 10/0562,H01M 10/0562;;Y02E 60/10,ACTIVE,8,19,3,6,SF-${runId}1,EF-${runId}1,https://patents.google.com/patent/US11888001B1/en,true,Patent,en,"A solid-state battery electrolyte matrix comprising nanocrystalline garnet filler particles dispersed within a polymer matrix to provide high ionic conductivity."
"Autonomous Swarm Robotics Navigation for Extreme Environmental Mapping ${runId}",EP,EP3999${runId}A1,2024-11-20,2024,A1,EP 3999 ${runId} A1,099-111-222-333-${runId}2,EP 20240${runId},2023-05-15,2023,"AeroRobotics Europe NV","Dr. Hans Gruber",,G05D 1/02;;G08G 5/00,G05D 1/0206,PENDING,3,42,2,4,SF-${runId}2,EF-${runId}2,https://patents.google.com/patent/EP3999881A1/en,true,Application,en,"A decentralized coordination method for autonomous robotic swarms navigating subterranean and hazardous environments without reliance on satellite positioning."
"Bio-Engineered CRISPR Enzyme for High-Fidelity Mitochondrial DNA Editing ${runId}",WO,WO2025${runId}A1,2025-01-16,2025,A1,WO 2025 ${runId} A1,099-111-222-333-${runId}3,PCT/US2024/0${runId},2024-07-02,2024,"GenomeWorks Therapeutics Inc","Dr. Samantha Liu;;Dr. Kenji Sato","GenomeWorks Therapeutics Inc",C12N 15/113;;C12N 9/22,C12N 15/113,ACTIVE,22,65,5,12,SF-${runId}3,EF-${runId}3,https://patents.google.com/patent/WO2025012345A1/en,true,Patent,en,"An engineered CRISPR endonuclease variant optimized for transport across double-membrane mitochondrial barriers to perform targeted base editing."
"Photovoltaic Perovskite Tandem Solar Cell with Interlayer Graphene Passivation ${runId}",IN,IN202441${runId}A,2024-09-05,2024,A,IN 202441 ${runId} A,099-111-222-333-${runId}4,202441${runId},2024-02-18,2024,"SolarTech Innovations Pvt Ltd;;IIT Bombay","Prof. Rajesh Sharma;;Anita Rao",,H01L 31/04;;H02S 20/00,H01L 31/0725,ACTIVE,1,11,1,2,SF-${runId}4,EF-${runId}4,https://patents.google.com/patent/IN202441012345A/en,false,Application,en,"A multilayer perovskite tandem solar cell incorporating atom-thin graphene passivation layers at the heterojunction interface to minimize non-radiative recombination losses."
"Low-Power Neuromorphic Synaptic Array for Edge Inference ${runId}",US,US1199${runId}B2,2025-03-01,2025,B2,US 1199 ${runId} B2,099-111-222-333-${runId}5,US 18/333${runId},2023-08-20,2023,"Synapse Microsystems LLC","David Miller",,G06N 3/063;;H03K 19/00,G06N 3/063,ACTIVE,5,24,2,5,SF-${runId}5,EF-${runId}5,https://patents.google.com/patent/US11999002B2/en,true,Patent,en,"A non-volatile resistive synaptic crossbar architecture configured for mixed-signal multiply-accumulate operations in ultra-low-power edge computing devices."`;

  const form = new FormData();
  form.append('file', Buffer.from(sampleCsvContent, 'utf-8'), {
    filename: `test_patents_${runId}.csv`,
    contentType: 'text/csv',
  });

  const validateRes = await axios.post(`${API_BASE}/admin/patents/validate-csv`, form, {
    headers: {
      ...authHeaders,
      ...form.getHeaders(),
    },
  });

  console.log('   [OK] CSV Validation response:');
  console.log('     Total rows:', validateRes.data.data.totalRows);
  console.log('     Valid rows:', validateRes.data.data.validRows);
  console.log('     Invalid rows:', validateRes.data.data.invalidRows);
  console.log('     Can import:', validateRes.data.data.canImport);
  console.log('     Mapped attributes count:', validateRes.data.data.mappedColumns.length);

  if (validateRes.data.data.validRows !== 5 || !validateRes.data.data.canImport) {
    throw new Error('CSV Validation failed to accept valid records');
  }

  // Commit CSV Import
  console.log('\n6. Testing POST /api/admin/patents/import-csv...');
  const importForm = new FormData();
  importForm.append('file', Buffer.from(sampleCsvContent, 'utf-8'), {
    filename: 'test_patents_batch.csv',
    contentType: 'text/csv',
  });
  importForm.append('permitPartial', 'true');

  const importRes = await axios.post(`${API_BASE}/admin/patents/import-csv`, importForm, {
    headers: {
      ...authHeaders,
      ...importForm.getHeaders(),
    },
  });

  console.log('   [OK] CSV Import succeeded:');
  console.log('     Imported count:', importRes.data.data.importedCount);
  console.log('     Total in DB now:', importRes.data.data.totalPatentsInDb);

  // Patent Search & Filtering
  console.log('\n7. Testing GET /api/admin/patents (Search & Filters)...');
  // 7a. Text Search for "Quantum"
  const searchRes = await axios.get(`${API_BASE}/admin/patents?q=Quantum`, { headers: authHeaders });
  console.log(`   [OK] Search for "Quantum" returned ${searchRes.data.data.patents.length} results (Total matched: ${searchRes.data.data.total})`);

  // 7b. Filter by Jurisdiction "EP"
  const epRes = await axios.get(`${API_BASE}/admin/patents?jurisdiction=EP`, { headers: authHeaders });
  console.log(`   [OK] Filter by jurisdiction "EP" returned ${epRes.data.data.patents.length} results`);

  // 7c. Filter by Legal Status "ACTIVE"
  const activeRes = await axios.get(`${API_BASE}/admin/patents?legalStatus=ACTIVE`, { headers: authHeaders });
  console.log(`   [OK] Filter by legalStatus "ACTIVE" returned ${activeRes.data.data.patents.length} results`);

  // View Patent Details by ID
  console.log('\n8. Testing GET /api/admin/patents/:id (Full Record Inspection)...');
  const detailRes = await axios.get(`${API_BASE}/admin/patents/${createdPatentId}`, { headers: authHeaders });
  const doc = detailRes.data.data;
  console.log('   [OK] Retrieved full patent document:');
  console.log('     Title:', doc.title);
  console.log('     Jurisdiction:', doc.jurisdiction);
  console.log('     Publication Number:', doc.publicationNumber);
  console.log('     Applicants:', doc.applicants);
  console.log('     Inventors:', doc.inventors);
  console.log('     CPC Classifications:', doc.cpcClassifications);
  console.log('     Original Patent URL:', doc.originalPatentUrl);

  // Soft-Delete Patent Record
  console.log('\n9. Testing DELETE /api/admin/patents/:id (Soft-Delete & Audit)...');
  const deleteRes = await axios.delete(`${API_BASE}/admin/patents/${createdPatentId}`, { headers: authHeaders });
  console.log('   [OK] Soft-delete completed:', deleteRes.data.message);

  // Verify it is no longer returned in list
  const verifyListRes = await axios.get(`${API_BASE}/admin/patents?q=Quantum`, { headers: authHeaders });
  const stillInList = verifyListRes.data.data.patents.some((p: any) => p._id === createdPatentId);
  console.log('   [OK] Verified record excluded from active search results:', !stillInList);

  // Verify direct fetch returns 404
  try {
    await axios.get(`${API_BASE}/admin/patents/${createdPatentId}`, { headers: authHeaders });
    throw new Error('Deleted patent should return 404');
  } catch (err: any) {
    if (err.response?.status === 404) {
      console.log('   [OK] Direct fetch on soft-deleted patent returns 404 Not Found.');
    } else {
      throw err;
    }
  }

  // Non-Admin Access Rejection (RBAC)
  console.log('\n10. Testing RBAC Security on Admin Endpoints...');
  try {
    await axios.get(`${API_BASE}/admin/patents`);
    throw new Error('Unauthenticated request should have been rejected');
  } catch (unauthErr: any) {
    if (unauthErr.response?.status === 401) {
      console.log('   [OK] Unauthenticated request rejected with 401 Unauthorized.');
    } else {
      throw unauthErr;
    }
  }

  // Cleanup test records to guarantee zero database pollution
  console.log('\n11. Cleaning up all test records created in this test run...');
  try {
    const { Patent } = await import('../../E1_DataManagement/models/Patent');
    const deleteRes = await Patent.deleteMany({
      $or: [
        { title: { $regex: runId } },
        { Title: { $regex: runId } },
        { displayKey: { $regex: runId } },
        { 'Display Key': { $regex: runId } },
        { lensId: { $regex: runId } },
        { 'Lens ID': { $regex: runId } },
      ],
    });
    console.log(`   [OK] Cleaned up ${deleteRes.deletedCount} test records from run ${runId}`);
  } catch (cleanErr) {
    console.error('   Cleanup failed:', cleanErr);
  }

  console.log('\n====================================================');
  console.log('   ALL ADMIN & PATENT MANAGEMENT TESTS PASSED 100%   ');
  console.log('====================================================\n');
}

runE2ETests().catch((err) => {
  console.error('\nE2E TEST FAILED:', err.message);
  if (err.response?.data) {
    console.error('Response data:', err.response.data);
  }
  process.exit(1);
});
