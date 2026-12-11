import { disconnectDatabase } from '../config/database';

export default async function globalTeardown(): Promise<void> {
  await disconnectDatabase();
}
