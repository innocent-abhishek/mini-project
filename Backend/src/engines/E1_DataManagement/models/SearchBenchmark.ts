import { generateObjectIdHex, query } from '../database/database';

export interface IBenchmarkQuery {
  label: string;
  query: string;
  inProcessMs: number;
  multiProcessMs: number;
  match: boolean;
  total: number;
}

export interface ISearchBenchmark {
  _id: string;
  id: string;
  timestamp: Date;
  isLatest: boolean;
  dataset: {
    documentCount: number;
    totalTerms: number;
    indexingDurationMs: number;
    storageSizeBytes: number;
    compressedSizeBytes: number;
    indexVersion: string;
  };
  comparison: {
    inProcess: {
      avgLatencyMs: number;
      medianLatencyMs: number;
      p95LatencyMs: number;
      p99LatencyMs: number;
      throughputReqSec: number;
    };
    multiProcess: {
      avgLatencyMs: number;
      medianLatencyMs: number;
      p95LatencyMs: number;
      p99LatencyMs: number;
      throughputReqSec: number;
    };
    speedupRatio: number;
    latencyReductionPct: number;
    ipcOverheadMs: number;
  };
  concurrency: {
    fiveConcurrent: {
      inProcessMs: number;
      multiProcessMs: number;
      throughputInProc: number;
      throughputMultiProc: number;
      speedup: number;
    };
    tenConcurrent: {
      inProcessMs: number;
      multiProcessMs: number;
      throughputInProc: number;
      throughputMultiProc: number;
      speedup: number;
    };
  };
  queries: IBenchmarkQuery[];
  workerTelemetry: {
    totalWorkers: number;
    readyWorkers: number;
    averageResponseTimeMs: number;
    totalRequestsHandled: number;
    totalWorkerRestarts: number;
    errorRatePct: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

function hydrateBenchmark(row: any): ISearchBenchmark {
  return {
    _id: row.id,
    id: row.id,
    timestamp: new Date(row.timestamp),
    isLatest: Boolean(row.is_latest),
    dataset: row.dataset,
    comparison: row.comparison,
    concurrency: row.concurrency,
    queries: row.queries || [],
    workerTelemetry: row.worker_telemetry,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

export const SearchBenchmark = {
  findOne(filter: { isLatest?: boolean } = {}): Promise<ISearchBenchmark | null> & {
    lean: () => Promise<ISearchBenchmark | null>;
  } {
    const run = async (): Promise<ISearchBenchmark | null> => {
      const conditions: string[] = [];
      const params: any[] = [];
      if (filter.isLatest !== undefined) {
        params.push(filter.isLatest);
        conditions.push(`is_latest = $${params.length}`);
      }
      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const res = await query(
        `SELECT * FROM search_benchmarks ${whereSql} ORDER BY timestamp DESC LIMIT 1`,
        params
      );
      return res.rows[0] ? hydrateBenchmark(res.rows[0]) : null;
    };

    const promise = run() as Promise<ISearchBenchmark | null> & {
      lean: () => Promise<ISearchBenchmark | null>;
    };
    promise.lean = () => promise;
    return promise;
  },

  async updateMany(_filter: Record<string, any>, update: { isLatest: boolean }): Promise<void> {
    await query('UPDATE search_benchmarks SET is_latest = $1, updated_at = NOW()', [update.isLatest]);
  },

  async create(data: Omit<ISearchBenchmark, '_id' | 'id' | 'createdAt' | 'updatedAt'>): Promise<ISearchBenchmark> {
    const id = generateObjectIdHex();
    const res = await query(
      `INSERT INTO search_benchmarks (
        id, timestamp, is_latest, dataset, comparison, concurrency, queries, worker_telemetry
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *`,
      [
        id,
        data.timestamp || new Date(),
        data.isLatest ?? true,
        JSON.stringify(data.dataset),
        JSON.stringify(data.comparison),
        JSON.stringify(data.concurrency),
        JSON.stringify(data.queries || []),
        JSON.stringify(data.workerTelemetry),
      ]
    );
    return hydrateBenchmark(res.rows[0]);
  },

  async getStorageSizes(): Promise<{ storageSizeBytes: number; compressedSizeBytes: number }> {
    const res = await query<{ total_bytes: string; table_bytes: string }>(
      `SELECT
         pg_total_relation_size('inverted_index_terms')::text AS total_bytes,
         pg_relation_size('inverted_index_terms')::text AS table_bytes`
    );
    return {
      storageSizeBytes: parseInt(res.rows[0]?.total_bytes || '0', 10),
      compressedSizeBytes: parseInt(res.rows[0]?.table_bytes || '0', 10),
    };
  },
};
