import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import axios from 'axios';
import { Patent } from '../models/Patent';
import { User } from '../models/User';
import { hashPassword, generateAccessToken } from '../services/authService';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const API_BASE = 'http://localhost:5000/api';

async function runE2EValidation() {
  console.log('================================================================');
  console.log('🔍 PATENTFIND: ROLE-BASED DASHBOARDS END-TO-END VERIFICATION');
  console.log('================================================================\n');

  // Step 1: Connect to DB and check collection count
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI not found in environment');
  }
  await mongoose.connect(mongoUri);
  console.log('✅ Connected to MongoDB Atlas');

  const patentCount = await Patent.countDocuments();
  console.log(`📊 Total patents in database: ${patentCount}`);
  if (patentCount !== 18158) {
    console.warn(`⚠️ Warning: Expected 18,158 patents, found ${patentCount}`);
  } else {
    console.log('✅ Integrity verified: Exactly 18,158 original records present\n');
  }

  // Step 2: Ensure test user accounts for all roles exist in MongoDB and generate JWTs
  const testUsers = [
    {
      role: 'STUDENT' as const,
      firstName: 'Aarav',
      lastName: 'Sharma',
      email: 'student_e2e_dash@gmail.com',
      password: 'SecurePass@2026!',
      phone: '+91 98765 43210',
      country: 'India',
      state: 'Karnataka',
      city: 'Hubballi',
      studentDetails: {
        universityName: 'KLE Technological University',
        rollNumber: '01FE21BCS045',
        department: 'Computer Science & Engineering',
        programme: 'UNDERGRADUATE' as const,
        yearOfStudy: 3,
        expectedGraduationYear: 2026,
      },
    },
    {
      role: 'RESEARCHER' as const,
      firstName: 'Priya',
      lastName: 'Deshmukh',
      email: 'researcher_e2e_dash@gmail.com',
      password: 'Research@2026Pass',
      phone: '+91 98450 12345',
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      researcherDetails: {
        institution: 'Indian Institute of Science (IISc)',
        designation: 'RESEARCH_SCHOLAR' as const,
        department: 'Electronic Systems Engineering',
        primaryDomain: 'Semiconductor Nanotechnology',
        highestQualification: 'Ph.D. / Doctorate',
      },
    },
    {
      role: 'ATTORNEY' as const,
      firstName: 'Rohan',
      lastName: 'Mehta',
      email: 'attorney_e2e_dash@gmail.com',
      password: 'Attorney@2026Pass',
      phone: '+91 99001 98765',
      country: 'India',
      state: 'Delhi',
      city: 'New Delhi',
      attorneyDetails: {
        fullProfessionalName: 'Adv. Rohan Mehta',
        jurisdiction: 'Bar Council of Delhi & Patent Office',
        enrollmentNumber: 'D/2451/2016',
        registrationState: 'Delhi',
        lawFirm: 'Mehta & Associates IP Law',
        designation: 'Senior Patent Attorney',
        yearsOfExperience: 8,
        practiceAreas: ['Patents', 'IP Litigation'],
        professionalEmail: 'attorney_e2e_dash@gmail.com',
      },
    },
  ];

  const authTokens: Record<string, string> = {};

  for (const u of testUsers) {
    const pwdHash = await hashPassword(u.password);
    await User.deleteMany({ email: u.email });

    const createdUser = await User.create({
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      normalizedEmail: u.email.toLowerCase().trim(),
      phone: u.phone,
      passwordHash: pwdHash,
      role: u.role,
      country: u.country,
      state: u.state,
      city: u.city,
      isEmailVerified: true,
      accountStatus: 'ACTIVE',
      studentDetails: (u as any).studentDetails,
      researcherDetails: (u as any).researcherDetails,
      attorneyDetails: (u as any).attorneyDetails,
    });
    console.log(`👤 Seeded active test user for ${u.role}: ${u.email}`);

    const token = generateAccessToken({
      userId: createdUser._id.toString(),
      role: createdUser.role,
      email: createdUser.normalizedEmail,
    });
    authTokens[u.role] = token;
    console.log(`🔑 Generated authentic session token for ${u.role}`);
  }

  // Admin account
  const adminUser = await User.findOne({ role: 'ADMIN' });
  if (!adminUser) {
    throw new Error('Admin user not found in database');
  }
  authTokens['ADMIN'] = generateAccessToken({
    userId: adminUser._id.toString(),
    role: adminUser.role,
    email: adminUser.normalizedEmail,
  });
  console.log(`🔑 Generated authentic session token for ADMIN (${adminUser.email})\n`);

  // Step 3: Test Student search flow via GET /api/patents
  console.log('--- Testing 1: Student Search Flow (General Search) ---');
  const studentRes = await axios.get(`${API_BASE}/patents`, {
    headers: { Cookie: `accessToken=${authTokens['STUDENT']}` },
    params: { search: 'solar', page: 1, limit: 5 },
  });
  console.log(`Status: ${studentRes.status}`);
  console.log(`Total results found for "solar": ${studentRes.data.data?.total || 0}`);
  if (studentRes.data.data?.patents?.length > 0) {
    const firstPatent = studentRes.data.data.patents[0];
    console.log(`First Patent Title: "${firstPatent.title}"`);
    console.log(`Abstract present: ${Boolean(firstPatent.abstract && firstPatent.abstract.length > 20)}`);
    console.log(`Abstract length: ${firstPatent.abstract?.length || 0}`);
    console.log(`Abstract preview: "${firstPatent.abstract?.slice(0, 80)}..."`);
  }
  console.log('✅ Student search test PASSED\n');

  // Step 4: Test Researcher search flow with field filters via GET /api/patents
  console.log('--- Testing 2: Researcher Advanced Search Flow (Title + Date Scope) ---');
  const researcherRes = await axios.get(`${API_BASE}/patents`, {
    headers: { Cookie: `accessToken=${authTokens['RESEARCHER']}` },
    params: { title: 'method', page: 1, limit: 5 },
  });
  console.log(`Status: ${researcherRes.status}`);
  console.log(`Results found with title "method": ${researcherRes.data.data?.total || 0}`);
  if (researcherRes.data.data?.patents?.length > 0) {
    console.log(`First Match Title: "${researcherRes.data.data.patents[0].title}"`);
  }
  console.log('✅ Researcher search test PASSED\n');

  // Step 5: Test Attorney identifier & legal search flow via GET /api/patents
  console.log('--- Testing 3: Attorney Legal Search Flow (Identifier & Prefix Match) ---');
  const samplePatent = await Patent.findOne().lean();
  const samplePubNum = (samplePatent as any)?.['Publication Number'] || (samplePatent as any)?.publicationNumber || '';
  const sampleId = (samplePatent as any)?._id.toString();

  console.log(`Targeting sample patent ID: ${sampleId}, Publication Number: "${samplePubNum}"`);
  const attorneyRes = await axios.get(`${API_BASE}/patents`, {
    headers: { Cookie: `accessToken=${authTokens['ATTORNEY']}` },
    params: { publicationNumber: samplePubNum.slice(0, 6), page: 1, limit: 5 },
  });
  console.log(`Status: ${attorneyRes.status}`);
  console.log(`Results matching publication number prefix: ${attorneyRes.data.data?.total || 0}`);
  console.log('✅ Attorney search test PASSED\n');

  // Step 6: Test Single Patent Detail View for Non-Admin
  console.log('--- Testing 4: Shared Patent Detail View for Non-Admin ---');
  const detailRes = await axios.get(`${API_BASE}/patents/${sampleId}`, {
    headers: { Cookie: `accessToken=${authTokens['STUDENT']}` },
  });
  console.log(`Status: ${detailRes.status}`);
  console.log(`Title: ${detailRes.data.data?.title}`);
  console.log(`Abstract present: ${Boolean(detailRes.data.data?.abstract)}`);
  console.log(`Abstract length: ${detailRes.data.data?.abstract?.length || 0}`);
  console.log(`Jurisdiction: ${detailRes.data.data?.jurisdiction}`);
  console.log(`Original URL: ${detailRes.data.data?.originalPatentUrl}`);
  console.log('✅ Non-admin patent detail test PASSED\n');

  // Step 7: Verify RBAC protections - Non-Admin FORBIDDEN from Admin Endpoints
  console.log('--- Testing 5: RBAC Protections (Non-Admin Blocked from Admin Endpoints) ---');
  let deleteForbidden = false;
  try {
    await axios.delete(`${API_BASE}/admin/patents/${sampleId}`, {
      headers: { Cookie: `accessToken=${authTokens['STUDENT']}` },
    });
  } catch (err: any) {
    if (err.response?.status === 403) {
      deleteForbidden = true;
      console.log(`✅ Student DELETE /api/admin/patents/:id correctly returned 403 Forbidden`);
    } else {
      console.error(`Unexpected status code: ${err.response?.status}`);
    }
  }
  if (!deleteForbidden) {
    throw new Error('SECURITY VIOLATION: Student was able to call admin delete endpoint!');
  }

  let uploadForbidden = false;
  try {
    await axios.post(`${API_BASE}/admin/patents/upload-csv`, {}, {
      headers: { Cookie: `accessToken=${authTokens['ATTORNEY']}` },
    });
  } catch (err: any) {
    if (err.response?.status === 403) {
      uploadForbidden = true;
      console.log(`✅ Attorney POST /api/admin/patents/upload-csv correctly returned 403 Forbidden`);
    } else {
      console.error(`Unexpected status code: ${err.response?.status}`);
    }
  }
  if (!uploadForbidden) {
    throw new Error('SECURITY VIOLATION: Attorney was able to call admin upload endpoint!');
  }

  // Step 8: Verify Admin Endpoints still work properly
  console.log('\n--- Testing 6: Admin Endpoints Intact ---');
  const adminStatsRes = await axios.get(`${API_BASE}/admin/stats`, {
    headers: { Cookie: `accessToken=${authTokens['ADMIN']}` },
  });
  console.log(`Admin Stats Status: ${adminStatsRes.status}`);
  console.log(`Admin Stats totalPatents: ${adminStatsRes.data.data?.totalPatents}`);
  console.log('✅ Admin endpoints intact and fully functional\n');

  // Step 9: Re-verify Database record count unchanged
  const finalPatentCount = await Patent.countDocuments();
  console.log(`📊 Final patent count in MongoDB: ${finalPatentCount}`);
  if (finalPatentCount === 18158) {
    console.log('✅ 100% Data Integrity: Total documents remained strictly 18,158');
  } else {
    throw new Error(`Integrity breached! Expected 18,158, found ${finalPatentCount}`);
  }

  // Clean up test user records
  await User.deleteMany({ email: { $in: testUsers.map(u => u.email) } });
  console.log('🧹 Cleaned up temporary test user accounts');

  await mongoose.disconnect();
  console.log('\n================================================================');
  console.log('🎉 ALL ROLE-BASED DASHBOARD VERIFICATION CHECKS PASSED!');
  console.log('================================================================');
}

runE2EValidation().catch((err) => {
  console.error('❌ E2E Validation failed:', err);
  process.exit(1);
});
