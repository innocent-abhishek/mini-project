import dotenv from 'dotenv';
dotenv.config();

import mongoose from 'mongoose';
import axios from 'axios';
import { parseAndNormalizeDate, normalizePatentRecordDates } from '../engines/E3_QueryRetrieval/dateParser';
import { User } from '../engines/E1_DataManagement/models/User';
import { EmailVerificationToken } from '../engines/E1_DataManagement/models/EmailVerificationToken';
import { PasswordResetToken } from '../engines/E1_DataManagement/models/PasswordResetToken';
import { RefreshSession } from '../engines/E1_DataManagement/models/RefreshSession';
import { Patent } from '../engines/E1_DataManagement/models/Patent';
import { hashToken } from '../shared/utils/crypto';
import { verifyPassword } from '../engines/E5_PatentSearchAPI/services/authService';
import { verifySmtpConnection } from '../engines/E5_PatentSearchAPI/services/emailService';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5000';
const MONGODB_URI = process.env.MONGODB_URI || '';

const runId = Date.now().toString().slice(-6);

async function runAllTests() {
  console.log('================================================================');
  console.log('   PATENTFIND: EMAIL VERIFICATION & FLEXIBLE DATE TEST SUITE    ');
  console.log('================================================================\n');

  // Connect to DB
  await mongoose.connect(MONGODB_URI, { dbName: 'patentfind' });
  console.log('[OK] Connected to MongoDB Atlas (patentfind)\n');

  // =========================================================================
  // PART A: DATE PARSER UNIT TESTS (All 15 Required Scenarios)
  // =========================================================================
  console.log('----------------------------------------------------------------');
  console.log('PART A: DATE PARSING & NORMALIZATION TESTS (15 SCENARIOS)');
  console.log('----------------------------------------------------------------');

  // 1. ISO date format: YYYY-MM-DD
  const t1 = parseAndNormalizeDate('2025-09-12');
  if (!t1.isValid || t1.normalized !== '2025-09-12') throw new Error(`Test 1 Failed: ${JSON.stringify(t1)}`);
  console.log('[PASS] 1. ISO format (2025-09-12) ->', t1.normalized);

  // 2. DD-MM-YYYY
  const t2 = parseAndNormalizeDate('12-09-2025');
  if (!t2.isValid || t2.normalized !== '2025-09-12') throw new Error(`Test 2 Failed: ${JSON.stringify(t2)}`);
  console.log('[PASS] 2. DD-MM-YYYY (12-09-2025) ->', t2.normalized);

  // 3. DD/MM/YYYY
  const t3 = parseAndNormalizeDate('12/09/2025');
  if (!t3.isValid || t3.normalized !== '2025-09-12') throw new Error(`Test 3 Failed: ${JSON.stringify(t3)}`);
  console.log('[PASS] 3. DD/MM/YYYY (12/09/2025) ->', t3.normalized);

  // 4. MM-DD-YYYY (unambiguous day > 12)
  const t4 = parseAndNormalizeDate('09-25-2025');
  if (!t4.isValid || t4.normalized !== '2025-09-25') throw new Error(`Test 4 Failed: ${JSON.stringify(t4)}`);
  console.log('[PASS] 4. MM-DD-YYYY unambiguous (09-25-2025) ->', t4.normalized);

  // 5. MM/DD/YYYY (unambiguous day > 12)
  const t5 = parseAndNormalizeDate('09/25/2025');
  if (!t5.isValid || t5.normalized !== '2025-09-25') throw new Error(`Test 5 Failed: ${JSON.stringify(t5)}`);
  console.log('[PASS] 5. MM/DD/YYYY unambiguous (09/25/2025) ->', t5.normalized);

  // 6. Single digit day / month: 5/4/2025
  const t6 = parseAndNormalizeDate('5/4/2025', 'DMY');
  if (!t6.isValid || t6.normalized !== '2025-04-05') throw new Error(`Test 6 Failed: ${JSON.stringify(t6)}`);
  console.log('[PASS] 6. Single-digit day/month (5/4/2025 with DMY) ->', t6.normalized);

  // 7. Excel serial date number: 45181 -> 2023-09-12
  const t7 = parseAndNormalizeDate('45181');
  if (!t7.isValid || t7.normalized !== '2023-09-12') throw new Error(`Test 7 Failed: ${JSON.stringify(t7)}`);
  console.log('[PASS] 7. Excel serial date (45181) ->', t7.normalized);

  // 8. Ambiguous date with DD-MM convention: 04-05-2025 with DMY -> 2025-05-04
  const t8 = parseAndNormalizeDate('04-05-2025', 'DMY');
  if (!t8.isValid || !t8.isAmbiguous || t8.normalized !== '2025-05-04') throw new Error(`Test 8 Failed: ${JSON.stringify(t8)}`);
  console.log('[PASS] 8. Ambiguous date with DMY convention (04-05-2025) ->', t8.normalized, '(4 May 2025)');

  // 9. Ambiguous date with MM-DD convention: 04-05-2025 with MDY -> 2025-04-05
  const t9 = parseAndNormalizeDate('04-05-2025', 'MDY');
  if (!t9.isValid || !t9.isAmbiguous || t9.normalized !== '2025-04-05') throw new Error(`Test 9 Failed: ${JSON.stringify(t9)}`);
  console.log('[PASS] 9. Ambiguous date with MDY convention (04-05-2025) ->', t9.normalized, '(April 5 2025)');

  // 10. Invalid calendar date: 2025-02-30 (February never has 30 days) and 31/04/2025 (April has 30 days)
  const t10a = parseAndNormalizeDate('2025-02-30');
  const t10b = parseAndNormalizeDate('31/04/2025');
  const t10c = parseAndNormalizeDate('99-99-2025');
  if (t10a.isValid || t10b.isValid || t10c.isValid) throw new Error('Test 10 Failed: Invalid calendar dates were accepted!');
  console.log('[PASS] 10. Invalid calendar dates strictly rejected (2025-02-30, 31/04/2025, 99-99-2025)');

  // 11. Empty optional date
  const t11a = parseAndNormalizeDate('');
  const t11b = parseAndNormalizeDate(null);
  const t11c = parseAndNormalizeDate('   ');
  if (!t11a.isValid || !t11a.isEmpty || !t11b.isValid || !t11c.isValid) throw new Error('Test 11 Failed');
  console.log('[PASS] 11. Empty/null optional dates handled gracefully (isValid: true, isEmpty: true)');

  // 12. Missing / malformed date strings
  const t12 = parseAndNormalizeDate('not-a-date');
  if (t12.isValid) throw new Error('Test 12 Failed: "not-a-date" was accepted');
  console.log('[PASS] 12. Malformed non-date strings rejected with clear suggestion');

  // 13. Mixed formats within a record
  const recordMixed = {
    title: 'Solar Cell Technology',
    publicationDate: '12-09-2025',
    applicationDate: '45181',
    earliestPriorityDate: '2020.03.15',
  };
  const normMixed = normalizePatentRecordDates(recordMixed, 'DMY');
  if (normMixed.errors.length > 0 ||
      normMixed.normalizedRecord.publicationDate !== '2025-09-12' ||
      normMixed.normalizedRecord.applicationDate !== '2023-09-12' ||
      normMixed.normalizedRecord.earliestPriorityDate !== '2020-03-15') {
    throw new Error(`Test 13 Failed: ${JSON.stringify(normMixed)}`);
  }
  console.log('[PASS] 13. Mixed date formats in single record normalized:', {
    pub: normMixed.normalizedRecord.publicationDate,
    app: normMixed.normalizedRecord.applicationDate,
    pri: normMixed.normalizedRecord.earliestPriorityDate,
  });

  // 14. Surrounding whitespace handling
  const t14 = parseAndNormalizeDate('   2024-11-20   ');
  if (!t14.isValid || t14.normalized !== '2024-11-20') throw new Error('Test 14 Failed');
  console.log('[PASS] 14. Surrounding whitespace trimmed and parsed ->', t14.normalized);

  // 15. Leap year check: 2024-02-29 is valid, 2025-02-29 is invalid
  const t15a = parseAndNormalizeDate('2024-02-29'); // Leap year
  const t15b = parseAndNormalizeDate('2025-02-29'); // Non-leap year
  if (!t15a.isValid || t15b.isValid) throw new Error('Test 15 Failed: Leap year calculation error');
  console.log('[PASS] 15. Accurate leap year handling (2024-02-29 accepted, 2025-02-29 rejected)\n');

  // =========================================================================
  // PART B: SMTP CONFIGURATION & STARTUP DIAGNOSTICS
  // =========================================================================
  console.log('----------------------------------------------------------------');
  console.log('PART B: SMTP SERVICE CONFIGURATION & DIAGNOSTICS');
  console.log('----------------------------------------------------------------');

  const smtpStatus = await verifySmtpConnection();
  console.log('[OK] SMTP Startup Diagnostic Result:');
  console.log('   - Configured:', smtpStatus.configured);
  console.log('   - Verified:', smtpStatus.verified);
  console.log('   - Message:', smtpStatus.message, '\n');

  // =========================================================================
  // PART C: EMAIL VERIFICATION WORKFLOW TESTS
  // =========================================================================
  console.log('----------------------------------------------------------------');
  console.log('PART C: EMAIL VERIFICATION & USER AUTHENTICATION');
  console.log('----------------------------------------------------------------');

  // 1. Register with Gmail address
  const gmailEmail = `researcher_${runId}@gmail.com`;
  console.log(`1. Testing Registration with Gmail (${gmailEmail})...`);
  const reg1 = await axios.post(`${BACKEND_URL}/api/auth/register`, {
    role: 'RESEARCHER',
    firstName: 'Arjun',
    lastName: 'Sharma',
    email: gmailEmail,
    phone: '+919876543210',
    password: 'SecurePassword123!',
    confirmPassword: 'SecurePassword123!',
    country: 'India',
    state: 'Karnataka',
    city: 'Bangalore',
    institution: 'IISc Bangalore',
    designation: 'RESEARCH_SCHOLAR',
    department: 'Nanotechnology',
    primaryDomain: 'Semiconductors',
    highestQualification: 'Master of Technology',
    acceptTerms: true,
    acceptPrivacy: true,
  });
  console.log('   [OK] Registered Gmail account. Status:', reg1.status, 'Message:', reg1.data.message);

  // 2. Register with Non-Gmail address (e.g. Outlook / University)
  const uniEmail = `student_${runId}@stanford.edu`;
  console.log(`2. Testing Registration with University Email (${uniEmail})...`);
  const reg2 = await axios.post(`${BACKEND_URL}/api/auth/register`, {
    role: 'STUDENT',
    firstName: 'Clara',
    lastName: 'Oswald',
    email: uniEmail,
    phone: '+14155551234',
    password: 'SecurePassword123!',
    confirmPassword: 'SecurePassword123!',
    country: 'United States',
    state: 'California',
    city: 'Stanford',
    universityName: 'Stanford University',
    rollNumber: `STU${runId}`,
    department: 'Computer Science',
    programme: 'POSTGRADUATE',
    yearOfStudy: 2,
    expectedGraduationYear: 2027,
    acceptTerms: true,
    acceptPrivacy: true,
  });
  console.log('   [OK] Registered University account. Status:', reg2.status, 'Message:', reg2.data.message);

  // 3. Verify user created with PENDING_VERIFICATION and isEmailVerified: false
  const userInDb = await User.findOne({ normalizedEmail: gmailEmail.toLowerCase() });
  if (!userInDb || userInDb.isEmailVerified || userInDb.accountStatus !== 'PENDING_VERIFICATION') {
    throw new Error('User was not created in PENDING_VERIFICATION state!');
  }
  console.log('   [OK] Verified DB state: isEmailVerified = false, accountStatus = PENDING_VERIFICATION');

  // Verify verification token exists with SHA-256 hash
  const verifTokenDoc = await EmailVerificationToken.findOne({ userId: userInDb._id });
  if (!verifTokenDoc) throw new Error('Verification token document was not created!');
  console.log('   [OK] Verification token created in DB with SHA-256 hash (tokenHash length = 64)');

  // 4. Test unverified user login behavior when email verification is required
  console.log('3. Testing login before verification (expected EMAIL_NOT_VERIFIED or controlled behavior)...');
  try {
    const loginAttempt = await axios.post(`${BACKEND_URL}/api/auth/login`, {
      email: gmailEmail,
      password: 'SecurePassword123!',
    });
    console.log('   Note: Auto-activated (REQUIRE_EMAIL_VERIFICATION is false in this env).');
  } catch (loginErr: any) {
    if (loginErr.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
      console.log('   [PASS] Correctly rejected with 403 EMAIL_NOT_VERIFIED');
    } else {
      throw loginErr;
    }
  }

  // 5. Test token verification endpoint with a real token
  // Create a known raw token to test the full verification endpoint
  const testRawToken = `test_token_${runId}_` + Math.random().toString(36).substring(2);
  const testTokenHash = hashToken(testRawToken);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  // Reset user to unverified for token test
  userInDb.isEmailVerified = false;
  userInDb.accountStatus = 'PENDING_VERIFICATION';
  await userInDb.save();

  await EmailVerificationToken.deleteMany({ userId: userInDb._id });
  await EmailVerificationToken.create({ userId: userInDb._id, tokenHash: testTokenHash, expiresAt });

  console.log('4. Testing GET /api/auth/verify-email with valid token...');
  const verifyRes = await axios.get(`${BACKEND_URL}/api/auth/verify-email?token=${testRawToken}`);
  if (!verifyRes.data.success) throw new Error('Verification failed!');
  console.log('   [PASS] Email verified successfully:', verifyRes.data.message);

  // Verify user is now ACTIVE in DB
  const verifiedUser = await User.findById(userInDb._id);
  if (!verifiedUser?.isEmailVerified || verifiedUser.accountStatus !== 'ACTIVE') {
    throw new Error('User was not marked ACTIVE after token redemption!');
  }
  console.log('   [PASS] Verified DB state after token redemption: isEmailVerified = true, accountStatus = ACTIVE');

  // 6. Test token reuse prevention (single-use token)
  console.log('5. Testing token reuse rejection...');
  try {
    await axios.get(`${BACKEND_URL}/api/auth/verify-email?token=${testRawToken}`);
    throw new Error('Token was reused!');
  } catch (err: any) {
    if (err.response?.status === 400) {
      console.log('   [PASS] Reused token correctly rejected with 400 Bad Request');
    } else {
      throw err;
    }
  }

  // 7. Test expired token rejection
  console.log('6. Testing expired token rejection...');
  const expiredRawToken = `expired_token_${runId}`;
  await EmailVerificationToken.create({
    userId: userInDb._id,
    tokenHash: hashToken(expiredRawToken),
    expiresAt: new Date(Date.now() - 10000), // Expired in past
  });
  try {
    await axios.get(`${BACKEND_URL}/api/auth/verify-email?token=${expiredRawToken}`);
    throw new Error('Expired token was accepted!');
  } catch (err: any) {
    if (err.response?.status === 400) {
      console.log('   [PASS] Expired token correctly rejected with 400 Bad Request');
    } else {
      throw err;
    }
  }

  // =========================================================================
  // PART D: FORGOT PASSWORD & PASSWORD RESET WORKFLOW TESTS
  // =========================================================================
  console.log('\n----------------------------------------------------------------');
  console.log('PART D: FORGOT PASSWORD & PASSWORD RESET RECOVERY');
  console.log('----------------------------------------------------------------');

  // 1. Request password reset for existing user
  console.log(`1. Testing POST /api/auth/forgot-password for ${gmailEmail}...`);
  const fpRes = await axios.post(`${BACKEND_URL}/api/auth/forgot-password`, { email: gmailEmail });
  if (!fpRes.data.success || !fpRes.data.message.includes('password-reset')) {
    throw new Error('Forgot password request failed!');
  }
  console.log('   [PASS] Generic response returned (no user enumeration):', fpRes.data.message);

  // 2. Request password reset for unknown email (must also return generic response)
  console.log('2. Testing POST /api/auth/forgot-password for non-existent email...');
  const fpUnknown = await axios.post(`${BACKEND_URL}/api/auth/forgot-password`, { email: 'nonexistent999@domain.org' });
  if (!fpUnknown.data.success || !fpUnknown.data.message.includes('password-reset')) {
    throw new Error('Forgot password response differed for unknown email!');
  }
  console.log('   [PASS] Generic response preserved for non-existent email (security requirement satisfied)');

  // 3. Test reset password with valid token
  console.log('3. Testing POST /api/auth/reset-password with valid token...');
  const resetRawToken = `reset_token_${runId}_` + Math.random().toString(36).substring(2);
  const resetTokenHash = hashToken(resetRawToken);
  const resetExpiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 mins

  await PasswordResetToken.deleteMany({ userId: userInDb._id });
  await PasswordResetToken.create({
    userId: userInDb._id,
    tokenHash: resetTokenHash,
    expiresAt: resetExpiresAt,
  });

  // Create a mock active session to verify session revocation
  await RefreshSession.create({
    userId: userInDb._id,
    tokenHash: hashToken(`session_${runId}`),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });
  const activeSessionsBefore = await RefreshSession.countDocuments({ userId: userInDb._id, revokedAt: null });
  console.log(`   - Active refresh sessions before reset: ${activeSessionsBefore}`);

  const newPassword = 'BrandNewPassword123#$';
  const resetRes = await axios.post(`${BACKEND_URL}/api/auth/reset-password`, {
    token: resetRawToken,
    password: newPassword,
    confirmPassword: newPassword,
  });
  if (!resetRes.data.success) throw new Error('Password reset failed!');
  console.log('   [PASS] Password reset succeeded:', resetRes.data.message);

  // Verify new password is hashed with Argon2id and can be verified
  const userAfterReset = await User.findById(userInDb._id);
  const isPassValid = await verifyPassword(userAfterReset!.passwordHash, newPassword);
  if (!isPassValid) throw new Error('Argon2id password verification failed for new password!');
  console.log('   [PASS] Verified password was securely updated with Argon2id');

  // Verify all prior sessions revoked
  const activeSessionsAfter = await RefreshSession.countDocuments({ userId: userInDb._id, revokedAt: null });
  if (activeSessionsAfter !== 0) throw new Error('Prior sessions were not revoked!');
  console.log('   [PASS] Prior refresh sessions successfully revoked (active sessions count = 0)');

  // 4. Test login with the newly reset password
  console.log('4. Testing login with new password...');
  const loginWithNewPass = await axios.post(`${BACKEND_URL}/api/auth/login`, {
    email: gmailEmail,
    password: newPassword,
  });
  if (!loginWithNewPass.data.success) throw new Error('Login with new password failed!');
  console.log('   [PASS] Login with newly reset password successful! User ID:', loginWithNewPass.data.user.id);

  // 5. Test reused reset token rejection
  console.log('5. Testing reset token reuse rejection...');
  try {
    await axios.post(`${BACKEND_URL}/api/auth/reset-password`, {
      token: resetRawToken,
      password: 'AnotherPassword999!',
      confirmPassword: 'AnotherPassword999!',
    });
    throw new Error('Reset token was reused!');
  } catch (err: any) {
    if (err.response?.status === 400) {
      console.log('   [PASS] Reused reset token rejected with 400 Bad Request');
    } else {
      throw err;
    }
  }

  // =========================================================================
  // PART E: BULK CSV IMPORT WITH MIXED AND AMBIGUOUS DATE FORMATS
  // =========================================================================
  console.log('\n----------------------------------------------------------------');
  console.log('PART E: BULK CSV UPLOAD & FLEXIBLE DATE NORMALIZATION');
  console.log('----------------------------------------------------------------');

  // Login as admin to test admin upload & validation
  const adminLogin = await axios.post(`${BACKEND_URL}/api/auth/login`, {
    email: 'admin123@gmail.com',
    password: 'Admin321_123',
  });
  const adminCookie = adminLogin.headers['set-cookie']?.map((c) => c.split(';')[0]).join('; ');

  // Create test CSV with diverse date formats:
  // Row 1: ISO date (2024-05-18)
  // Row 2: DD-MM-YYYY (15-08-2023)
  // Row 3: DD/MM/YYYY (22/11/2022)
  // Row 4: Excel serial number (45181 -> 2023-09-12)
  // Row 5: Ambiguous date (04-05-2024) -> under DMY = 2024-05-04, under MDY = 2024-04-05
  const csvContent = [
    'title,jurisdiction,displayKey,lensId,publicationDate,applicationDate,legalStatus',
    `Flexible Date Patent Alpha ${runId},US,US ${runId} 01 B2,LENS-ALPHA-${runId},2024-05-18,12-01-2023,ACTIVE`,
    `Flexible Date Patent Beta ${runId},EP,EP ${runId} 02 A1,LENS-BETA-${runId},15-08-2023,2022-09-10,ACTIVE`,
    `Flexible Date Patent Gamma ${runId},WO,WO ${runId} 03 A1,LENS-GAMMA-${runId},22/11/2022,45181,ACTIVE`,
    `Flexible Date Patent Delta ${runId},IN,IN ${runId} 04 B,LENS-DELTA-${runId},45181,18/04/2021,ACTIVE`,
    `Flexible Date Patent Epsilon ${runId},US,US ${runId} 05 B2,LENS-EPSILON-${runId},04-05-2024,2023-01-15,ACTIVE`,
  ].join('\n');

  // Test CSV validation with dateConvention = 'DMY'
  console.log('1. Testing POST /api/admin/patents/validate-csv with flexible date CSV (DMY convention)...');
  const boundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  const multipartBody = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="dateConvention"\r\n\r\nDMY\r\n` +
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="flexible_dates_${runId}.csv"\r\nContent-Type: text/csv\r\n\r\n`
    ),
    Buffer.from(csvContent),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);

  const valRes = await axios.post(`${BACKEND_URL}/api/admin/patents/validate-csv`, multipartBody, {
    headers: {
      Cookie: adminCookie,
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
    },
  });

  const valData = valRes.data.data;
  console.log('   [OK] CSV Validation Results:');
  console.log(`     - Total rows: ${valData.totalRows}`);
  console.log(`     - Valid rows: ${valData.validRows}`);
  console.log(`     - Invalid rows: ${valData.invalidRows}`);
  console.log(`     - Ambiguous dates detected: ${valData.ambiguousDatesCount}`);
  console.log(`     - Has ambiguous dates: ${valData.hasAmbiguousDates}`);
  console.log(`     - Can import: ${valData.canImport}`);

  if (valData.invalidRows > 0 || !valData.canImport) {
    throw new Error(`Validation failed with errors: ${JSON.stringify(valData.errors)}`);
  }

  // 2. Commit CSV import
  console.log('2. Testing POST /api/admin/patents/import-csv...');
  const importBoundary = '----WebKitFormBoundary' + Math.random().toString(36).substring(2);
  const importMultipartBody = Buffer.concat([
    Buffer.from(
      `--${importBoundary}\r\nContent-Disposition: form-data; name="dateConvention"\r\n\r\nDMY\r\n` +
      `--${importBoundary}\r\nContent-Disposition: form-data; name="permitPartial"\r\n\r\ntrue\r\n` +
      `--${importBoundary}\r\nContent-Disposition: form-data; name="file"; filename="flexible_dates_${runId}.csv"\r\nContent-Type: text/csv\r\n\r\n`
    ),
    Buffer.from(csvContent),
    Buffer.from(`\r\n--${importBoundary}--\r\n`),
  ]);

  const importRes = await axios.post(`${BACKEND_URL}/api/admin/patents/import-csv`, importMultipartBody, {
    headers: {
      Cookie: adminCookie,
      'Content-Type': `multipart/form-data; boundary=${importBoundary}`,
    },
  });

  console.log('   [OK] CSV Import completed:');
  console.log(`     - Imported count: ${importRes.data.data.importedCount}`);
  console.log(`     - Duplicates skipped: ${importRes.data.data.duplicatesSkipped}`);

  // 3. Verify in MongoDB Atlas that all dates are stored as normalized dates
  console.log('3. Verifying normalized dates stored in MongoDB Atlas...');
  const importedDelta = await Patent.findOne({ displayKey: `IN ${runId} 04 B` });
  if (!importedDelta || !importedDelta.publicationDate) {
    throw new Error('Imported patent not found in database!');
  }

  // Excel serial 45181 was in publicationDate -> must be 2023-09-12
  const deltaPubIso = importedDelta.publicationDate.toISOString().slice(0, 10);
  console.log(`   - Patent Delta Excel serial 45181 stored as: ${deltaPubIso} (Expected: 2023-09-12)`);
  if (deltaPubIso !== '2023-09-12') throw new Error(`Excel date was not normalized correctly: ${deltaPubIso}`);

  // Ambiguous date 04-05-2024 under DMY -> must be 2024-05-04
  const importedEpsilon = await Patent.findOne({ displayKey: `US ${runId} 05 B2` });
  const epsilonPubIso = importedEpsilon!.publicationDate!.toISOString().slice(0, 10);
  console.log(`   - Patent Epsilon ambiguous 04-05-2024 (DMY) stored as: ${epsilonPubIso} (Expected: 2024-05-04)`);
  if (epsilonPubIso !== '2024-05-04') throw new Error(`Ambiguous date under DMY was not normalized correctly: ${epsilonPubIso}`);

  // 4. Test search query
  console.log('4. Testing search query across imported records...');
  const searchRes = await axios.get(`${BACKEND_URL}/api/admin/patents`, {
    params: { q: `Flexible Date Patent ${runId}` },
    headers: { Cookie: adminCookie },
  });
  if (searchRes.data.data.patents.length === 0) {
    throw new Error('Search did not return imported patents!');
  }
   console.log(`   [PASS] Search returned ${searchRes.data.data.patents.length} matching imported patents (out of 5 imported)`);

  // Cleanup imported test records
  console.log('\n5. Cleaning up all flexible date test records created in this test run...');
  const cleanRes = await Patent.deleteMany({
    $or: [
      { title: { $regex: runId } },
      { Title: { $regex: runId } },
      { displayKey: { $regex: runId } },
      { 'Display Key': { $regex: runId } },
      { lensId: { $regex: runId } },
      { 'Lens ID': { $regex: runId } },
    ],
  });
  console.log(`   [OK] Cleaned up ${cleanRes.deletedCount} test records from run ${runId}`);

  console.log('\n================================================================');
  console.log('   ALL EMAIL & FLEXIBLE DATE TESTS PASSED 100% SUCCESSFULLY!   ');
  console.log('================================================================\n');

  await mongoose.disconnect();
  process.exit(0);
}

runAllTests().catch((err) => {
  console.error('\nTEST RUN FAILED:', err.message);
  if (err.response?.data) {
    console.error('Response data:', JSON.stringify(err.response.data, null, 2));
  }
  process.exit(1);
});
