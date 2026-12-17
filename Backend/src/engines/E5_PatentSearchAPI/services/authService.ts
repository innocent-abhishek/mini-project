import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../../../shared/config/env';
import { generateSecureToken, hashToken } from '../../../shared/utils/crypto';
import { RefreshSession } from '../../E1_DataManagement/models/RefreshSession';

export const hashPassword = async (password: string): Promise<string> => {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
};

export const verifyPassword = async (hash: string, password: string): Promise<boolean> => {
  return argon2.verify(hash, password);
};

export interface AccessTokenPayload {
  userId: string;
  role: string;
  email: string;
}

export const generateAccessToken = (payload: AccessTokenPayload): string => {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_EXPIRY as jwt.SignOptions['expiresIn'],
    issuer: 'patentfind',
    audience: 'patentfind-client',
  });
};

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'patentfind',
    audience: 'patentfind-client',
  }) as AccessTokenPayload;
};

export const createRefreshSession = async (
  userId: string,
  deviceMetadata: { userAgent?: string; ip?: string }
): Promise<string> => {
  const token = generateSecureToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.REFRESH_TOKEN_EXPIRY_DAYS);

  await RefreshSession.create({
    userId: String(userId),
    tokenHash,
    expiresAt,
    deviceMetadata,
  });

  return token;
};

export const rotateRefreshToken = async (
  oldTokenHash: string,
  userId: string,
  deviceMetadata: { userAgent?: string; ip?: string }
): Promise<{ newToken: string; reused: boolean }> => {
  const session = await RefreshSession.findOne({ tokenHash: oldTokenHash });

  if (!session) {
    return { newToken: '', reused: false };
  }

  if (session.revokedAt) {
    // Token reuse detected — revoke all sessions for this user
    await RefreshSession.updateMany(
      { userId: session.userId, revokedAt: null },
      { revokedAt: new Date() }
    );
    return { newToken: '', reused: true };
  }

  if (session.expiresAt < new Date()) {
    await RefreshSession.findByIdAndDelete(session._id);
    return { newToken: '', reused: false };
  }

  // Revoke old session
  session.revokedAt = new Date();
  await session.save();

  // Create new session
  const newToken = await createRefreshSession(String(userId), deviceMetadata);
  return { newToken, reused: false };
};

export const revokeAllUserSessions = async (userId: string): Promise<void> => {
  await RefreshSession.updateMany(
    { userId: String(userId), revokedAt: null },
    { revokedAt: new Date() }
  );
};
