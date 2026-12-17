import dotenv from 'dotenv';
dotenv.config();
import axios from 'axios';
import mongoose from 'mongoose';
import { User } from '../../E1_DataManagement/models/User';

const BACKEND_URL = 'http://localhost:5000/api';

async function runTest() {
  console.log('--- Starting Live Registration & Role Switching API Verification ---');

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI not set');
  }

  await mongoose.connect(uri, { dbName: 'patentfind' });
  console.log('Connected to MongoDB patentfind database');

  const timestamp = Date.now();

  // Test 1: Student registration WITHOUT areaOfInterest
  console.log('\n[TEST 1] Registering Student without areaOfInterest...');
  const studentEmail = `student.test.${timestamp}@gmail.com`;
  const studentPayload = {
    role: 'STUDENT',
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: studentEmail,
    phone: '+91 98765 43210',
    password: 'SecurePass@2026!',
    confirmPassword: 'SecurePass@2026!',
    country: 'India',
    state: 'Karnataka',
    city: 'Hubballi',
    organization: 'KLE Tech',
    acceptTerms: true,
    acceptPrivacy: true,
    universityName: 'KLE Technological University',
    universityEmail: 'student@kle.ac.in',
    rollNumber: '01FE21BCS045',
    department: 'Computer Science & Engineering',
    programme: 'UNDERGRADUATE',
    yearOfStudy: 3,
    expectedGraduationYear: 2026,
    // Note: areaOfInterest is NOT provided
  };

  const studentRes = await axios.post(`${BACKEND_URL}/auth/register`, studentPayload);
  console.log('Student Registration Response:', studentRes.data);

  // Check MongoDB for student
  const studentDoc = await User.findOne({ email: studentEmail });
  if (!studentDoc) throw new Error('Student document not found in MongoDB');
  console.log('Student Saved in MongoDB:');
  console.log('  Role:', studentDoc.role);
  console.log('  Email:', studentDoc.email);
  console.log('  RoleSpecificDetails:', JSON.stringify(studentDoc.roleSpecificDetails, null, 2));
  if ((studentDoc.roleSpecificDetails as any)?.areaOfInterest) {
    throw new Error('areaOfInterest should NOT be present in roleSpecificDetails!');
  }
  console.log('  [PASS] areaOfInterest confirmed ABSENT in MongoDB student document.');

  // Test 2: Researcher registration (simulating switch from Student where previous fields are omitted)
  console.log('\n[TEST 2] Registering Researcher (isolated payload, no student fields)...');
  const researcherEmail = `researcher.test.${timestamp}@gmail.com`;
  const researcherPayload = {
    role: 'RESEARCHER',
    firstName: 'Dr. Priya',
    lastName: 'Deshmukh',
    email: researcherEmail,
    phone: '+91 98450 12345',
    password: 'Research@2026Pass',
    confirmPassword: 'Research@2026Pass',
    country: 'India',
    state: 'Karnataka',
    city: 'Bengaluru',
    organization: 'IISc Bengaluru',
    acceptTerms: true,
    acceptPrivacy: true,
    institution: 'Indian Institute of Science (IISc)',
    designation: 'RESEARCH_SCHOLAR',
    department: 'Department of Electronic Systems Engineering',
    primaryDomain: 'Semiconductor Nanotechnology',
    secondaryInterests: ['Optoelectronics', 'Quantum Materials'],
    orcidId: '0000-0002-1825-0097',
    institutionalEmail: 'priya@iisc.ac.in',
    highestQualification: 'Ph.D. / Doctorate',
  };

  const researcherRes = await axios.post(`${BACKEND_URL}/auth/register`, researcherPayload);
  console.log('Researcher Registration Response:', researcherRes.data);

  // Check MongoDB for researcher
  const researcherDoc = await User.findOne({ email: researcherEmail });
  if (!researcherDoc) throw new Error('Researcher document not found in MongoDB');
  console.log('Researcher Saved in MongoDB:');
  console.log('  Role:', researcherDoc.role);
  console.log('  Email:', researcherDoc.email);
  console.log('  RoleSpecificDetails:', JSON.stringify(researcherDoc.roleSpecificDetails, null, 2));
  
  const rDetails = researcherDoc.roleSpecificDetails as any;
  if (rDetails?.universityName || rDetails?.rollNumber || rDetails?.programme) {
    throw new Error('Student fields leaked into Researcher roleSpecificDetails!');
  }
  console.log('  [PASS] Verified: 0 student fields leaked into Researcher details.');

  // Test 3: Attorney registration (simulating switch from Researcher where previous fields are omitted)
  console.log('\n[TEST 3] Registering Attorney (isolated payload, no researcher/student fields)...');
  const attorneyEmail = `attorney.test.${timestamp}@gmail.com`;
  const attorneyPayload = {
    role: 'ATTORNEY',
    firstName: 'Adv. Rajesh',
    lastName: 'Nambiar',
    email: attorneyEmail,
    phone: '+91 98860 99887',
    password: 'Attorney@2026Pass',
    confirmPassword: 'Attorney@2026Pass',
    country: 'India',
    state: 'Karnataka',
    city: 'Bengaluru',
    organization: 'Nambiar & Associates IP Law',
    acceptTerms: true,
    acceptPrivacy: true,
    fullProfessionalName: 'Adv. Rajesh K. Nambiar',
    jurisdiction: 'Bar Council of India / High Court of Karnataka',
    enrollmentNumber: 'KAR/4521/2014',
    registrationState: 'Karnataka, India',
    lawFirm: 'Nambiar & Associates IP Law',
    designation: 'Managing Partner & Registered Patent Attorney',
    yearsOfExperience: 12,
    practiceAreas: ['Intellectual Property', 'Patent Law', 'Technology Law'],
    professionalEmail: 'rajesh@nambiariplaw.com',
  };

  const attorneyRes = await axios.post(`${BACKEND_URL}/auth/register`, attorneyPayload);
  console.log('Attorney Registration Response:', attorneyRes.data);

  // Check MongoDB for attorney
  const attorneyDoc = await User.findOne({ email: attorneyEmail });
  if (!attorneyDoc) throw new Error('Attorney document not found in MongoDB');
  console.log('Attorney Saved in MongoDB:');
  console.log('  Role:', attorneyDoc.role);
  console.log('  Email:', attorneyDoc.email);
  console.log('  RoleSpecificDetails:', JSON.stringify(attorneyDoc.roleSpecificDetails, null, 2));

  const aDetails = attorneyDoc.roleSpecificDetails as any;
  if (aDetails?.institution || aDetails?.primaryDomain || aDetails?.universityName) {
    throw new Error('Researcher/Student fields leaked into Attorney roleSpecificDetails!');
  }
  console.log('  [PASS] Verified: 0 researcher/student fields leaked into Attorney details.');

  // Clean up test documents
  await User.deleteMany({ email: { $in: [studentEmail, researcherEmail, attorneyEmail] } });
  console.log('\nCleaned up verification test documents from MongoDB.');

  await mongoose.disconnect();
  console.log('\n=== ALL REGISTRATION VERIFICATION TESTS PASSED SUCCESSFULLY! ===');
}

runTest().catch((err) => {
  console.error('Test Failed:', err.response?.data || err.message);
  process.exit(1);
});
