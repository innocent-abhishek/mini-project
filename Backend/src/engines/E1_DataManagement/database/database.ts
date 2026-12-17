import crypto from 'crypto';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { logger } from '../../../shared/utils/logger';

let pool: Pool | null = null;
let isConnected = false;
let currentDbName = 'patentfind';

function resolveConnectionString(overrideUri?: string): string {
  const uri = overrideUri || process.env.DATABASE_URL;
  if (!uri) {
    throw new Error('DATABASE_URL environment variable is not set');
  }
  return uri;
}

export const getPool = (): Pool => {
  if (!pool) {
    const connectionString = resolveConnectionString();
    const maxClients = parseInt(process.env.PG_POOL_MAX || '20', 10);
    pool = new Pool({
      connectionString,
      max: maxClients,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    pool.on('error', (err) => {
      logger.error('Unexpected PostgreSQL idle client error:', err);
    });
  }
  return pool;
};

export const query = async <T extends QueryResultRow = any>(
  text: string,
  params?: any[]
): Promise<QueryResult<T>> => {
  return getPool().query<T>(text, params);
};

export const withTransaction = async <T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> => {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const connectDatabase = async (overrideConnectionString?: string): Promise<void> => {
  if (isConnected && pool) return;

  if (overrideConnectionString) {
    process.env.DATABASE_URL = overrideConnectionString;
  }

  try {
    const activePool = getPool();
    const res = await activePool.query<{ db: string }>('SELECT current_database() AS db');
    currentDbName = res.rows[0]?.db || 'patentfind';
    isConnected = true;
    logger.info(`PostgreSQL connected successfully to database: ${currentDbName}`);
  } catch (error) {
    logger.error('PostgreSQL connection error:', error);
    throw error;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  if (!pool) {
    isConnected = false;
    return;
  }
  await pool.end();
  pool = null;
  isConnected = false;
  logger.info('PostgreSQL disconnected');
};

export const isDatabaseConnected = (): boolean => isConnected && pool !== null;

export const getDatabaseName = (): string => currentDbName;

export const generateObjectIdHex = (): string => {
  const timestamp = Math.floor(Date.now() / 1000)
    .toString(16)
    .padStart(8, '0');
  const random = crypto.randomBytes(8).toString('hex');
  return `${timestamp}${random}`;
};

export const isValidId = (id: string | undefined | null): boolean => {
  return typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);
};
