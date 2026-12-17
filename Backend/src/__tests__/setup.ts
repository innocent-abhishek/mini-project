import dotenv from 'dotenv';
import path from 'path';
import { connectDatabase } from '../engines/E1_DataManagement/database/database';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export default async function globalSetup(): Promise<void> {
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ||
    (process.env.DATABASE_URL
      ? process.env.DATABASE_URL.replace(/\/patentfind(\?.*)?$/, '/patentfind_test$1')
      : 'postgresql://postgres:veena12345@localhost:5432/patentfind_test');
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-for-jest-testing-only';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-jest-testing-only';
  process.env.NODE_ENV = 'test';

  await connectDatabase(process.env.DATABASE_URL);
}
