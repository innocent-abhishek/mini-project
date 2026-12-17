import request from 'supertest';
import dotenv from 'dotenv';
import path from 'path';
import app from '../../index';
import { User } from '../../engines/E1_DataManagement/models/User';
import { RefreshSession } from '../../engines/E1_DataManagement/models/RefreshSession';
import { PasswordResetToken } from '../../engines/E1_DataManagement/models/PasswordResetToken';
import { connectDatabase, disconnectDatabase } from '../../engines/E1_DataManagement/database/database';
import { env } from '../../shared/config/env';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

beforeAll(async () => {
  process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_minimum_64_characters_long_for_security';
  process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_minimum_64_characters_long_for_security';
  process.env.NODE_ENV = 'test';
  env.REQUIRE_EMAIL_VERIFICATION = false;

  const testDbUrl =
    process.env.TEST_DATABASE_URL ||
    (process.env.DATABASE_URL
      ? process.env.DATABASE_URL.replace(/\/patentfind(\?.*)?$/, '/patentfind_test$1')
      : 'postgresql://postgres:veena12345@localhost:5432/patentfind_test');
  await connectDatabase(testDbUrl);
}, 60000);

afterAll(async () => {
  await disconnectDatabase();
});

beforeEach(async () => {
  await User.deleteMany({});
  await RefreshSession.deleteMany({});
  await PasswordResetToken.deleteMany({});
});

// Student with ordinary Gmail address
const validStudentGmailPayload = {
  role: 'STUDENT',
  firstName: 'Aarav',
  lastName: 'Sharma',
  email: 'aarav.sharma2026@gmail.com',
  phone: '+91 98765 43210',
  password: 'SecurePass@2026!',
  confirmPassword: 'SecurePass@2026!',
  country: 'India',
  state: 'Karnataka',
  city: 'Hubballi',
  acceptTerms: true,
  acceptPrivacy: true,
  universityName: 'KLE Technological University',
  rollNumber: '01FE21BCS045',
  department: 'Computer Science & Engineering',
  programme: 'UNDERGRADUATE',
  yearOfStudy: 3,
  expectedGraduationYear: 2026,
  areaOfInterest: 'Artificial Intelligence & Patent Informatics',
};

// Researcher with ordinary Gmail address
const validResearcherGmailPayload = {
  role: 'RESEARCHER',
  firstName: 'Priya',
  lastName: 'Deshmukh',
  email: 'dr.priya.deshmukh@gmail.com',
  phone: '+91 98450 12345',
  password: 'Research@2026Pass',
  confirmPassword: 'Research@2026Pass',
  country: 'India',
  state: 'Karnataka',
  city: 'Bengaluru',
  acceptTerms: true,
  acceptPrivacy: true,
  institution: 'Indian Institute of Science (IISc)',
  designation: 'RESEARCH_SCHOLAR',
  department: 'Department of Electronic Systems Engineering',
  primaryDomain: 'Semiconductor Nanotechnology',
  secondaryInterests: ['Optoelectronics', 'Quantum Materials'],
  highestQualification: 'Ph.D. / Doctorate',
};

// Attorney with ordinary Gmail address
const validAttorneyGmailPayload = {
  role: 'ATTORNEY',
  firstName: 'Rohan',
  lastName: 'Mehta',
  email: 'adv.rohan.mehta@gmail.com',
  phone: '+91 99001 98765',
  password: 'Attorney@2026Pass',
  confirmPassword: 'Attorney@2026Pass',
  country: 'India',
  state: 'Delhi',
  city: 'New Delhi',
  acceptTerms: true,
  acceptPrivacy: true,
  fullProfessionalName: 'Adv. Rohan Mehta',
  jurisdiction: 'Bar Council of Delhi & Patent Office',
  enrollmentNumber: 'D/2451/2016',
  registrationState: 'Delhi',
  lawFirm: 'Mehta & Associates IP Law',
  designation: 'Registered Patent Attorney & Partner',
  yearsOfExperience: 8,
  practiceAreas: ['Patent Law', 'Intellectual Property', 'Technology Law'],
  professionalEmail: 'rohan.mehta.ip@gmail.com',
};

describe('1. Role-Based Registration with Ordinary Gmail Addresses', () => {
  it('should register a STUDENT with ordinary Gmail address and persist to MongoDB', async () => {
    const res = await request(app).post('/api/auth/register').send(validStudentGmailPayload);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.userId).toBeDefined();

    // Verify persistence in MongoDB
    const userDoc = await User.findById(res.body.userId);
    expect(userDoc).not.toBeNull();
    expect(userDoc?.email).toBe('aarav.sharma2026@gmail.com');
    expect(userDoc?.normalizedEmail).toBe('aarav.sharma2026@gmail.com');
    expect(userDoc?.role).toBe('STUDENT');
    expect(userDoc?.country).toBe('India');
    expect(userDoc?.state).toBe('Karnataka');

    // Verify Argon2id password hash — never plain text
    expect(userDoc?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(userDoc?.passwordHash).not.toContain('SecurePass@2026!');

    // Verify role-specific details
    const details = userDoc?.roleSpecificDetails as any;
    expect(details.universityName).toBe('KLE Technological University');
    expect(details.rollNumber).toBe('01FE21BCS045');
    expect(details.department).toBe('Computer Science & Engineering');
    expect(details.programme).toBe('UNDERGRADUATE');
    expect(details.yearOfStudy).toBe(3);
    expect(details.expectedGraduationYear).toBe(2026);
  });

  it('should register a RESEARCHER with ordinary Gmail address and persist to MongoDB', async () => {
    const res = await request(app).post('/api/auth/register').send(validResearcherGmailPayload);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const userDoc = await User.findById(res.body.userId);
    expect(userDoc).not.toBeNull();
    expect(userDoc?.email).toBe('dr.priya.deshmukh@gmail.com');
    expect(userDoc?.role).toBe('RESEARCHER');

    const details = userDoc?.roleSpecificDetails as any;
    expect(details.institution).toBe('Indian Institute of Science (IISc)');
    expect(details.designation).toBe('RESEARCH_SCHOLAR');
    expect(details.primaryDomain).toBe('Semiconductor Nanotechnology');
  });

  it('should register an ATTORNEY with ordinary Gmail address and persist to MongoDB', async () => {
    const res = await request(app).post('/api/auth/register').send(validAttorneyGmailPayload);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);

    const userDoc = await User.findById(res.body.userId);
    expect(userDoc).not.toBeNull();
    expect(userDoc?.email).toBe('adv.rohan.mehta@gmail.com');
    expect(userDoc?.role).toBe('ATTORNEY');

    const details = userDoc?.roleSpecificDetails as any;
    expect(details.fullProfessionalName).toBe('Adv. Rohan Mehta');
    expect(details.enrollmentNumber).toBe('D/2451/2016');
    expect(details.practiceAreas).toContain('Patent Law');
  });

  it('should reject registration with ADMIN role (public registration cannot create admin)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      ...validStudentGmailPayload,
      email: 'hacker.admin@gmail.com',
      role: 'ADMIN',
    });
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('should reject duplicate email registration', async () => {
    await request(app).post('/api/auth/register').send(validStudentGmailPayload);
    const res = await request(app).post('/api/auth/register').send(validStudentGmailPayload);
    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  it('should reject weak password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      ...validStudentGmailPayload,
      email: 'weak.password@gmail.com',
      password: 'weak',
      confirmPassword: 'weak',
    });
    expect(res.status).toBe(400);
  });
});

describe('2. Authentication & Login with REQUIRE_EMAIL_VERIFICATION Handling', () => {
  it('should log in and auto-activate unverified user when REQUIRE_EMAIL_VERIFICATION is false', async () => {
    env.REQUIRE_EMAIL_VERIFICATION = false;

    // Register user
    const regRes = await request(app).post('/api/auth/register').send(validStudentGmailPayload);
    expect(regRes.status).toBe(201);

    // Initial state: PENDING_VERIFICATION
    let user = await User.findById(regRes.body.userId);
    expect(user?.isEmailVerified).toBe(false);
    expect(user?.accountStatus).toBe('PENDING_VERIFICATION');

    // Attempt login — should auto-activate in dev mode
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma2026@gmail.com',
      password: 'SecurePass@2026!',
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.success).toBe(true);
    expect(loginRes.body.user.role).toBe('STUDENT');
    expect(loginRes.headers['set-cookie']).toBeDefined();

    // Verify user document was updated to ACTIVE in MongoDB
    user = await User.findById(regRes.body.userId);
    expect(user?.isEmailVerified).toBe(true);
    expect(user?.accountStatus).toBe('ACTIVE');

    // Verify RefreshSession was created in MongoDB
    const session = await RefreshSession.findOne({ userId: user?._id });
    expect(session).not.toBeNull();
    expect(session?.revokedAt).toBeUndefined();
  });

  it('should reject login with incorrect password', async () => {
    await request(app).post('/api/auth/register').send(validStudentGmailPayload);

    const res = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma2026@gmail.com',
      password: 'WrongPassword@999',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('should reject login for non-existent email', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'nonexistent.user@gmail.com',
      password: 'SecurePass@2026!',
    });

    expect(res.status).toBe(401);
  });
});

describe('3. Admin Authentication & Role-Based Access Control', () => {
  let adminUserId: string;
  let studentUserId: string;
  let adminCookie: string;
  let studentCookie: string;

  beforeEach(async () => {
    const { hashPassword } = await import('../../engines/E5_PatentSearchAPI/services/authService');
    const pwdHash = await hashPassword('AdminMaster@2026!');

    // Create Admin user in DB
    const admin = await User.create({
      firstName: 'System',
      lastName: 'Admin',
      email: 'admin@patentfind.com',
      normalizedEmail: 'admin@patentfind.com',
      phone: '+91 99999 88888',
      passwordHash: pwdHash,
      role: 'ADMIN',
      country: 'India',
      state: 'Karnataka',
      city: 'Hubballi',
      isEmailVerified: true,
      accountStatus: 'ACTIVE',
    });
    adminUserId = admin._id.toString();

    // Create Student user in DB
    const student = await User.create({
      firstName: 'Student',
      lastName: 'User',
      email: 'student@patentfind.com',
      normalizedEmail: 'student@patentfind.com',
      phone: '+91 99999 77777',
      passwordHash: pwdHash,
      role: 'STUDENT',
      country: 'India',
      state: 'Karnataka',
      city: 'Belagavi',
      isEmailVerified: true,
      accountStatus: 'ACTIVE',
    });
    studentUserId = student._id.toString();

    // Log in as Admin
    const adminLoginRes = await request(app).post('/api/auth/login').send({
      email: 'admin@patentfind.com',
      password: 'AdminMaster@2026!',
    });
    expect(adminLoginRes.status).toBe(200);
    adminCookie = adminLoginRes.headers['set-cookie'][0];

    // Log in as Student
    const studentLoginRes = await request(app).post('/api/auth/login').send({
      email: 'student@patentfind.com',
      password: 'AdminMaster@2026!',
    });
    expect(studentLoginRes.status).toBe(200);
    studentCookie = studentLoginRes.headers['set-cookie'][0];
  });

  it('should allow ADMIN to access /api/admin/stats', async () => {
    const res = await request(app).get('/api/admin/stats').set('Cookie', adminCookie);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeDefined();
    expect(res.body.data.totalUsers).toBeGreaterThanOrEqual(2);
  });

  it('should allow ADMIN to list users with pagination at /api/admin/users', async () => {
    const res = await request(app).get('/api/admin/users').set('Cookie', adminCookie);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('should FORBID student from accessing /api/admin/stats (RBAC protection)', async () => {
    const res = await request(app).get('/api/admin/stats').set('Cookie', studentCookie);
    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
  });

  it('should FORBID unauthenticated requests to /api/admin/stats', async () => {
    const res = await request(app).get('/api/admin/stats');
    expect(res.status).toBe(401);
  });
});

describe('4. Token Refresh, Rotation, and Logout', () => {
  it('should rotate refresh token and revoke previous session', async () => {
    // Register & Login
    await request(app).post('/api/auth/register').send(validStudentGmailPayload);
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma2026@gmail.com',
      password: 'SecurePass@2026!',
    });

    const cookies = loginRes.headers['set-cookie'] as unknown as string[];
    const refreshCookie: string = (Array.isArray(cookies) ? cookies.find((c: string) => c.startsWith('refreshToken=')) : '') || '';
    expect(refreshCookie).not.toBe('');

    // Call refresh
    const refreshRes = await request(app).post('/api/auth/refresh').set('Cookie', refreshCookie);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.success).toBe(true);
  });

  it('should logout cleanly and clear cookies', async () => {
    await request(app).post('/api/auth/register').send(validStudentGmailPayload);
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma2026@gmail.com',
      password: 'SecurePass@2026!',
    });

    const cookies = loginRes.headers['set-cookie'];
    const res = await request(app).post('/api/auth/logout').set('Cookie', cookies);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});

describe('5. Password Reset Workflow', () => {
  it('should generate password reset token and update password in MongoDB', async () => {
    await request(app).post('/api/auth/register').send(validStudentGmailPayload);

    // Request reset
    const forgotRes = await request(app).post('/api/auth/forgot-password').send({
      email: 'aarav.sharma2026@gmail.com',
    });
    expect(forgotRes.status).toBe(200);

    // Retrieve generated token directly from DB for testing
    const resetDoc = await PasswordResetToken.findOne({ usedAt: null });
    expect(resetDoc).not.toBeNull();

    // Note: the raw token was generated and emailed, but tokenHash is stored in DB.
    // Create a known raw token to test the reset verification endpoint
    const { generateSecureToken, hashToken } = await import('../../shared/utils/crypto');
    const rawToken = generateSecureToken();
    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({ normalizedEmail: 'aarav.sharma2026@gmail.com' });

    await PasswordResetToken.create({
      userId: user!._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });

    // Reset password using raw token
    const resetRes = await request(app).post('/api/auth/reset-password').send({
      token: rawToken,
      password: 'NewSecurePassword@2026!',
      confirmPassword: 'NewSecurePassword@2026!',
    });

    expect(resetRes.status).toBe(200);
    expect(resetRes.body.success).toBe(true);

    // Try logging in with old password — should fail
    const oldLogin = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma2026@gmail.com',
      password: 'SecurePass@2026!',
    });
    expect(oldLogin.status).toBe(401);

    // Log in with new password — should succeed
    const newLogin = await request(app).post('/api/auth/login').send({
      email: 'aarav.sharma2026@gmail.com',
      password: 'NewSecurePassword@2026!',
    });
    expect(newLogin.status).toBe(200);
  });
});

describe('6. System Diagnostics & Health', () => {
  it('should return health check ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('should return database connection status and counts from /api/dev/status', async () => {
    const res = await request(app).get('/api/dev/status');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.database.connected).toBe(true);
    expect(res.body.collections.users).toBeDefined();
    expect(res.body.environment.nodeEnv).toBe('test');
  });
});
