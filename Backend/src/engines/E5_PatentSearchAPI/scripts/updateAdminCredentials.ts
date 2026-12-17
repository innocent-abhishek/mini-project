import dotenv from 'dotenv';
dotenv.config();

import { connectDatabase, disconnectDatabase } from '../../E1_DataManagement/database/database';
import { User } from '../../E1_DataManagement/models/User';
import { RefreshSession } from '../../E1_DataManagement/models/RefreshSession';
import { hashPassword } from '../services/authService';
import { createAuditLog } from '../../../shared/utils/auditLog';
import { logger } from '../../../shared/utils/logger';

export const updateAdminCredentials = async (
  bootstrapSecret?: string,
  newEmail?: string,
  newPassword?: string
): Promise<{ success: boolean; message: string; adminId?: string; email?: string }> => {
  const secret = bootstrapSecret || process.argv[2] || process.env.ADMIN_BOOTSTRAP_SECRET;
  const email = newEmail || process.argv[3] || process.env.NEW_ADMIN_EMAIL || process.env.ADMIN_EMAIL;
  const password = newPassword || process.argv[4] || process.env.NEW_ADMIN_PASSWORD;

  const expectedSecret = process.env.ADMIN_BOOTSTRAP_SECRET;

  if (!expectedSecret || secret !== expectedSecret) {
    logger.error('Invalid or missing bootstrap secret for admin credential update.');
    return { success: false, message: 'Invalid or missing bootstrap secret.' };
  }

  if (!email || !email.includes('@')) {
    logger.error('Valid administrator email address is required.');
    return { success: false, message: 'Valid email address is required.' };
  }

  if (!password || password.length < 8) {
    logger.error('Administrator password must be at least 8 characters.');
    return { success: false, message: 'Password must be at least 8 characters.' };
  }

  await connectDatabase();

  const normalizedNewEmail = email.toLowerCase().trim();

  // Check if a non-admin account is already using the target email
  const existingWithEmail = await User.findOne({ normalizedEmail: normalizedNewEmail });
  if (existingWithEmail && existingWithEmail.role !== 'ADMIN') {
    logger.error('The specified email is already in use by a non-administrator account.');
    await disconnectDatabase();
    return { success: false, message: 'Email in use by another non-admin account.' };
  }

  // Find the existing ADMIN account
  let admin = await User.findOne({ role: 'ADMIN' });

  const passwordHash = await hashPassword(password);

  if (admin) {
    logger.info('Reconciling existing Administrator account:', { previousEmail: admin.email, newEmail: normalizedNewEmail });
    admin.email = normalizedNewEmail;
    admin.normalizedEmail = normalizedNewEmail;
    admin.passwordHash = passwordHash;
    admin.role = 'ADMIN';
    admin.accountStatus = 'ACTIVE';
    admin.isEmailVerified = true;
    await admin.save();
  } else {
    logger.info('No administrator exists. Creating new Administrator account:', { email: normalizedNewEmail });
    admin = await User.create({
      firstName: 'System',
      lastName: 'Administrator',
      email: normalizedNewEmail,
      normalizedEmail: normalizedNewEmail,
      phone: '+91 99999 00000',
      passwordHash,
      role: 'ADMIN',
      country: 'India',
      state: 'Karnataka',
      city: 'Hubballi',
      isEmailVerified: true,
      accountStatus: 'ACTIVE',
    });
  }

  // Revoke all existing refresh sessions for this administrator to prevent stale sessions
  await RefreshSession.deleteMany({ userId: admin._id });

  // Log audit event
  await createAuditLog('ADMIN_CREDENTIALS_UPDATED', {
    actorId: admin._id,
    metadata: {
      email: normalizedNewEmail,
      updatedAt: new Date().toISOString(),
    },
  });

  logger.info('[OK] Administrator credentials updated successfully for:', { email: normalizedNewEmail });

  return {
    success: true,
    message: `Administrator credentials successfully configured for ${normalizedNewEmail}`,
    adminId: admin._id.toString(),
    email: normalizedNewEmail,
  };
};

// Execute if run directly from CLI
if (require.main === module) {
  updateAdminCredentials()
    .then(async (result) => {
      console.log(result.message);
      await disconnectDatabase();
      process.exit(result.success ? 0 : 1);
    })
    .catch(async (err) => {
      console.error('Update failed:', err.message);
      await disconnectDatabase();
      process.exit(1);
    });
}
