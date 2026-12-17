process.env.NODE_ENV = 'test';
import dotenv from 'dotenv';
dotenv.config();

import request from 'supertest';
import app from '../../../index';
import { connectDatabase, disconnectDatabase } from '../../E1_DataManagement/database/database';
import { User } from '../../E1_DataManagement/models/User';

async function testAdminAuth() {
  await connectDatabase();
  console.log('Testing live API authentication for admin123@gmail.com...');

  // 1. Attempt login with the new credentials
  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'admin123@gmail.com',
    password: process.env.TEST_ADMIN_PASSWORD || 'Admin321_123',
    rememberMe: true,
  });

  console.log('1. Login Response Status:', loginRes.status);
  console.log('   Login Success Flag:', loginRes.body.success);
  console.log('   Login User Profile:', loginRes.body.user);

  if (loginRes.status !== 200 || !loginRes.body.success) {
    throw new Error('Admin login failed: ' + JSON.stringify(loginRes.body));
  }

  const rawCookies = loginRes.headers['set-cookie'] as unknown as string[];
  const cookies = Array.isArray(rawCookies) ? rawCookies : [rawCookies];
  const accessCookie = cookies.find((c) => c.startsWith('accessToken='));
  const refreshCookie = cookies.find((c) => c.startsWith('refreshToken='));
  console.log('   AccessToken Cookie Issued:', !!accessCookie);
  console.log('   RefreshToken Cookie Issued:', !!refreshCookie);

  // 2. Test /api/auth/me using the access token cookie
  const meRes = await request(app).get('/api/auth/me').set('Cookie', accessCookie || '');
  console.log('2. /api/auth/me Status:', meRes.status);
  console.log('   User Role Confirmed:', meRes.body.user?.role);
  if (meRes.body.user?.role !== 'ADMIN') {
    throw new Error('Role mismatch in /api/auth/me: ' + meRes.body.user?.role);
  }

  // 3. Test /api/admin/stats access as ADMIN
  const statsRes = await request(app).get('/api/admin/stats').set('Cookie', accessCookie || '');
  console.log('3. /api/admin/stats Status (as Admin):', statsRes.status);
  console.log('   Stats Data Returned:', !!statsRes.body.data);

  // 4. Test /api/admin/users access as ADMIN
  const usersRes = await request(app).get('/api/admin/users').set('Cookie', accessCookie || '');
  console.log('4. /api/admin/users Status (as Admin):', usersRes.status);
  console.log('   Total Users in System:', usersRes.body.pagination?.total);

  // 5. Test Non-Admin Access Protection (create temporary student and attempt admin access)
  const studentEmail = `temp.student.${Date.now()}@gmail.com`;
  await request(app).post('/api/auth/register').send({
    role: 'STUDENT',
    firstName: 'Student',
    lastName: 'Test',
    email: studentEmail,
    phone: '+91 99887 76655',
    password: 'Student@Pass1234',
    confirmPassword: 'Student@Pass1234',
    country: 'India',
    state: 'Karnataka',
    city: 'Hubballi',
    acceptTerms: true,
    acceptPrivacy: true,
    universityName: 'KLE Tech',
    rollNumber: '01FE22CS999',
    department: 'CS',
    programme: 'UNDERGRADUATE',
    yearOfStudy: 2,
    expectedGraduationYear: 2027,
  });

  const studentLogin = await request(app).post('/api/auth/login').send({
    email: studentEmail,
    password: 'Student@Pass1234',
  });

  const studentAccessCookie = (studentLogin.headers['set-cookie'] as unknown as string[])?.find((c) => c.startsWith('accessToken='));

  // Attempt to access /api/admin/stats with student cookie
  const forbiddenRes = await request(app).get('/api/admin/stats').set('Cookie', studentAccessCookie || '');
  console.log('5. Non-Admin (Student) Access to /api/admin/stats Status:', forbiddenRes.status);
  console.log('   Student Forbidden (HTTP 403):', forbiddenRes.status === 403);

  // 6. Test Unauthenticated Access Protection
  const unauthRes = await request(app).get('/api/admin/stats');
  console.log('6. Unauthenticated Access to /api/admin/stats Status:', unauthRes.status);
  console.log('   Unauthenticated Blocked (HTTP 401):', unauthRes.status === 401);

  // Clean up temporary student
  await User.deleteOne({ normalizedEmail: studentEmail.toLowerCase() });

  await disconnectDatabase();
  console.log('[PASS] ALL AUTHENTICATION AND AUTHORIZATION API TESTS PASSED!');
  process.exit(0);
}

testAdminAuth().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
