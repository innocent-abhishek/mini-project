import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../../E1_DataManagement/database/database';
import { User } from '../../E1_DataManagement/models/User';
import { hashPassword } from '../services/authService';
import { logger } from '../../../shared/utils/logger';

/**
 * Bootstrap Admin Script
 * Run with: npm run bootstrap-admin
 *
 * Usage: ADMIN_BOOTSTRAP_SECRET=<secret> ts-node src/scripts/bootstrapAdmin.ts <secret> <password>
 */
const bootstrapAdmin = async (): Promise<void> => {
  const [, , bootstrapSecret, adminPassword] = process.argv;

  const expectedSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
  const adminEmail = process.env.ADMIN_EMAIL;

  if (!expectedSecret || bootstrapSecret !== expectedSecret) {
    logger.error('Invalid or missing bootstrap secret.');
    process.exit(1);
  }

  if (!adminEmail) {
    logger.error('ADMIN_EMAIL environment variable is not set.');
    process.exit(1);
  }

  if (!adminPassword || adminPassword.length < 12) {
    logger.error('Admin password must be at least 12 characters.');
    process.exit(1);
  }

  await connectDatabase();

  const existingAdmin = await User.findOne({ role: 'ADMIN' });
  if (existingAdmin) {
    logger.warn('An Administrator account already exists in the system. Bootstrap refused.');
    await disconnectDatabase();
    process.exit(1);
  }

  const passwordHash = await hashPassword(adminPassword);

  const admin = await User.create({
    firstName: 'System',
    lastName: 'Administrator',
    email: adminEmail,
    normalizedEmail: adminEmail.toLowerCase(),
    phone: '+0000000000',
    passwordHash,
    role: 'ADMIN',
    country: 'Global',
    state: 'Global',
    city: 'Global',
    isEmailVerified: true,
    accountStatus: 'ACTIVE',
  });

  const { createAuditLog } = await import('../../../shared/utils/auditLog');
  await createAuditLog('ADMIN_BOOTSTRAPPED', {
    actorId: admin._id,
    metadata: { email: adminEmail, initializedAt: new Date().toISOString() },
  });

  logger.info(`[OK] Administrator account created successfully for ${adminEmail}`);
  await disconnectDatabase();
  process.exit(0);
};

bootstrapAdmin().catch((err) => {
  logger.error('Bootstrap failed:', err);
  process.exit(1);
});
