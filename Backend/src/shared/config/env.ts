import dotenv from 'dotenv';
dotenv.config();

export const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  DATABASE_URL: process.env.DATABASE_URL || '',
  PG_DB_NAME: process.env.PG_DB_NAME || (process.env.NODE_ENV === 'test' ? 'patentfind_test' : 'patentfind'),
  MONGODB_URI: process.env.MONGODB_URI || '',
  MONGODB_DB_NAME: process.env.MONGODB_DB_NAME || (process.env.NODE_ENV === 'test' ? 'patentfind_test' : 'patentfind'),
  get JWT_ACCESS_SECRET(): string {
    return process.env.JWT_ACCESS_SECRET || 'dev_jwt_access_secret_key_minimum_64_characters_long_for_security_123456';
  },
  get JWT_REFRESH_SECRET(): string {
    return process.env.JWT_REFRESH_SECRET || 'dev_jwt_refresh_secret_key_minimum_64_characters_long_for_security_123456';
  },
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:5173',
  BACKEND_URL: process.env.BACKEND_URL || 'http://localhost:5000',
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587', 10),
  SMTP_SECURE: process.env.SMTP_SECURE === 'true' || parseInt(process.env.SMTP_PORT || '587', 10) === 465,
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASSWORD: process.env.SMTP_PASSWORD || '',
  SMTP_FROM: process.env.SMTP_FROM || (process.env.SMTP_USER ? `PatentFind <${process.env.SMTP_USER}>` : 'PatentFind <noreply@patentfind.com>'),
  ADMIN_BOOTSTRAP_SECRET: process.env.ADMIN_BOOTSTRAP_SECRET || '',
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || '',
  // Set to 'false' to allow login without email verification (development mode)
  REQUIRE_EMAIL_VERIFICATION: process.env.REQUIRE_EMAIL_VERIFICATION !== 'false',
  ACCESS_TOKEN_EXPIRY: '15m',
  REFRESH_TOKEN_EXPIRY_DAYS: 30,
  VERIFICATION_TOKEN_EXPIRY_HOURS: 24,
  RESET_TOKEN_EXPIRY_MINUTES: 30,
};

export const isSmtpConfigured = (): boolean => {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD);
};

export const validateEnv = (): void => {
  if (process.env.NODE_ENV === 'test') {
    if (!process.env.JWT_ACCESS_SECRET) process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_minimum_64_characters_long_for_security';
    if (!process.env.JWT_REFRESH_SECRET) process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_minimum_64_characters_long_for_security';
    return;
  }
  const required = [
    'DATABASE_URL',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
  ];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
};
