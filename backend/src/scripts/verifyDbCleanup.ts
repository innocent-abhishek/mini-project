import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

import { User } from '../models/User';
import { RefreshSession } from '../models/RefreshSession';
import { EmailVerificationToken } from '../models/EmailVerificationToken';
import { PasswordResetToken } from '../models/PasswordResetToken';
import { AuditLog } from '../models/AuditLog';
import { connectDatabase, disconnectDatabase } from '../config/database';

async function main() {
  console.log('Connecting to MongoDB Atlas...');
  await connectDatabase();

  const db = mongoose.connection.db;
  console.log('Database Name:', db?.databaseName);

  console.log('Syncing Mongoose indexes for all models...');
  await User.syncIndexes();
  await RefreshSession.syncIndexes();
  await EmailVerificationToken.syncIndexes();
  await PasswordResetToken.syncIndexes();
  await AuditLog.syncIndexes();
  console.log('✓ All Mongoose indexes synchronized.');

  // List all collections and their indexes
  const collections = await db?.listCollections().toArray();
  console.log('Collections in patentfind DB:');
  for (const col of collections || []) {
    const indexes = await db?.collection(col.name).indexes();
    console.log(` - ${col.name}: [${indexes?.map((i) => Object.keys(i.key).join('+')).join(', ')}]`);
  }

  // Create a verified test student document
  const testEmail = `student.test.${Date.now()}@gmail.com`;
  console.log(`Creating test student document (${testEmail})...`);
  const newUser = await User.create({
    firstName: 'Arjun',
    lastName: 'Kulkarni',
    email: testEmail,
    normalizedEmail: testEmail.toLowerCase(),
    phone: '+91 98450 11223',
    passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$verifiedTestHash1234567890',
    role: 'STUDENT',
    country: 'India',
    state: 'Karnataka',
    city: 'Hubballi',
    isEmailVerified: true,
    accountStatus: 'ACTIVE',
    roleSpecificDetails: {
      universityName: 'KLE Technological University',
      rollNumber: '01FE22BCS012',
      department: 'Computer Science',
      programme: 'UNDERGRADUATE',
      yearOfStudy: 3,
      expectedGraduationYear: 2026,
    },
  });

  console.log(`✓ User document created successfully with ID: ${newUser._id}`);

  // Retrieve and verify from Atlas
  const retrieved = await User.findById(newUser._id);
  if (!retrieved) {
    throw new Error('Verification failed: User document was not found after creation.');
  }
  console.log('✓ Document verified in MongoDB Atlas:');
  console.log(`   ID: ${retrieved._id}`);
  console.log(`   Email: ${retrieved.email}`);
  console.log(`   Role: ${retrieved.role}`);
  console.log(`   Status: ${retrieved.accountStatus}`);
  console.log(`   University: ${(retrieved.roleSpecificDetails as any)?.universityName}`);

  // Clean up the temporary test user
  await User.findByIdAndDelete(newUser._id);
  console.log('✓ Test user document cleaned up.');

  // Check remaining permanent users
  const adminCount = await User.countDocuments({ role: 'ADMIN' });
  const totalCount = await User.countDocuments();
  console.log(`Current users in patentfind: ${totalCount} (Admin accounts: ${adminCount})`);

  await disconnectDatabase();
  console.log('✓ Disconnected cleanly.');
  process.exit(0);
}

main().catch((err) => {
  console.error('Error during verification:', err);
  process.exit(1);
});
