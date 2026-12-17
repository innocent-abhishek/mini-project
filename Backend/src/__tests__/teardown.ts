import { disconnectDatabase } from '../engines/E1_DataManagement/database/database';

export default async function globalTeardown(): Promise<void> {
  await disconnectDatabase();
}
