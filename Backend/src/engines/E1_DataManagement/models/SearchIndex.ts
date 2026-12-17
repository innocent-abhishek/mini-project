import { generateObjectIdHex, query, withTransaction } from '../database/database';

export interface IPosting {
  patentId: string;
  tf: {
    title: number;
    abstract: number;
    inventors: number;
    applicants: number;
    classifications: number;
    other: number;
  };
  totalTf: number;
}

export interface IInvertedIndexTerm {
  _id?: string;
  term: string;
  docFrequency: number;
  postings: IPosting[];
  createdAt?: Date;
  updatedAt?: Date;
}

export type IndexBuildStatus = 'IDLE' | 'BUILDING' | 'READY' | 'FAILED';

export interface ISearchIndexMeta {
  _id: string;
  id: string;
  indexVersion: string;
  buildStatus: IndexBuildStatus;
  documentCount: number;
  totalTerms: number;
  buildTimestamp: Date;
  lastBuildDurationMs: number;
  buildError?: string;
  indexedFields: string[];
  allPatentIds: string[];
  createdAt: Date;
  updatedAt: Date;
  save: () => Promise<ISearchIndexMeta>;
}

function hydrateMeta(row: any): ISearchIndexMeta {
  const meta: ISearchIndexMeta = {
    _id: row.id,
    id: row.id,
    indexVersion: row.index_version,
    buildStatus: row.build_status,
    documentCount: row.document_count,
    totalTerms: row.total_terms,
    buildTimestamp: new Date(row.build_timestamp),
    lastBuildDurationMs: row.last_build_duration_ms,
    buildError: row.build_error ?? undefined,
    indexedFields: row.indexed_fields || [],
    allPatentIds: row.all_patent_ids || [],
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    async save() {
      const res = await query(
        `UPDATE search_index_metadata
         SET index_version = $2,
             build_status = $3,
             document_count = $4,
             total_terms = $5,
             build_timestamp = $6,
             last_build_duration_ms = $7,
             build_error = $8,
             indexed_fields = $9,
             all_patent_ids = $10,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          meta._id,
          meta.indexVersion,
          meta.buildStatus,
          meta.documentCount,
          meta.totalTerms,
          meta.buildTimestamp,
          meta.lastBuildDurationMs,
          meta.buildError ?? null,
          JSON.stringify(meta.indexedFields || []),
          JSON.stringify(meta.allPatentIds || []),
        ]
      );
      if (res.rows[0]) {
        meta.updatedAt = new Date(res.rows[0].updated_at);
      }
      return meta;
    },
  };
  return meta;
}

export const InvertedIndexTerm = {
  async findDictionary(): Promise<Array<{ term: string; docFrequency: number }>> {
    const res = await query<{ term: string; doc_frequency: number }>(
      'SELECT term, doc_frequency FROM inverted_index_terms'
    );
    return res.rows.map((r) => ({ term: r.term, docFrequency: r.doc_frequency }));
  },

  async findByTerm(term: string): Promise<IInvertedIndexTerm | null> {
    const res = await query<{
      term: string;
      doc_frequency: number;
      postings: IPosting[];
      created_at: Date;
      updated_at: Date;
    }>(
      'SELECT term, doc_frequency, postings, created_at, updated_at FROM inverted_index_terms WHERE term = $1 LIMIT 1',
      [term]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      term: row.term,
      docFrequency: row.doc_frequency,
      postings: row.postings || [],
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
    };
  },

  async findByTerms(terms: string[]): Promise<IInvertedIndexTerm[]> {
    if (terms.length === 0) return [];
    const res = await query<{
      term: string;
      doc_frequency: number;
      postings: IPosting[];
    }>(
      'SELECT term, doc_frequency, postings FROM inverted_index_terms WHERE term = ANY($1::text[])',
      [terms]
    );
    return res.rows.map((row) => ({
      term: row.term,
      docFrequency: row.doc_frequency,
      postings: row.postings || [],
    }));
  },

  async replaceAll(
    entries: Array<{ term: string; docFrequency: number; postings: IPosting[] }>,
    onBatchWritten?: (written: number, total: number) => void
  ): Promise<void> {
    const batchSize = 500;
    await withTransaction(async (client) => {
      await client.query('DELETE FROM inverted_index_terms');

      for (let i = 0; i < entries.length; i += batchSize) {
        const slice = entries.slice(i, i + batchSize);
        const terms = slice.map((s) => s.term);
        const docFreqs = slice.map((s) => s.docFrequency);
        const postingsJson = slice.map((s) => JSON.stringify(s.postings));

        await client.query(
          `INSERT INTO inverted_index_terms (term, doc_frequency, postings)
           SELECT * FROM UNNEST($1::text[], $2::int[], $3::jsonb[])`,
          [terms, docFreqs, postingsJson]
        );

        if (onBatchWritten) {
          onBatchWritten(Math.min(i + batchSize, entries.length), entries.length);
        }
      }
    });
  },

  async removePatentPostings(patentId: string): Promise<void> {
    const docId = String(patentId);
    const needle = JSON.stringify([{ patentId: docId }]);

    await withTransaction(async (client) => {
      const affected = await client.query<{ term: string; postings: IPosting[] }>(
        'SELECT term, postings FROM inverted_index_terms WHERE postings @> $1::jsonb',
        [needle]
      );

      for (const row of affected.rows) {
        const filtered = (row.postings || []).filter((p) => p.patentId !== docId);
        if (filtered.length === 0) {
          await client.query('DELETE FROM inverted_index_terms WHERE term = $1', [row.term]);
        } else {
          await client.query(
            `UPDATE inverted_index_terms
             SET postings = $2::jsonb, doc_frequency = $3, updated_at = NOW()
             WHERE term = $1`,
            [row.term, JSON.stringify(filtered), filtered.length]
          );
        }
      }
    });
  },

  async upsertPatentPostings(
    patentId: string,
    termPostings: Array<{ term: string; posting: IPosting }>
  ): Promise<Map<string, number>> {
    const docId = String(patentId);
    const needle = JSON.stringify([{ patentId: docId }]);
    const updatedFrequencies = new Map<string, number>();

    await withTransaction(async (client) => {
      // Remove any existing postings for this patentId first
      const affected = await client.query<{ term: string; postings: IPosting[] }>(
        'SELECT term, postings FROM inverted_index_terms WHERE postings @> $1::jsonb',
        [needle]
      );
      for (const row of affected.rows) {
        const filtered = (row.postings || []).filter((p) => p.patentId !== docId);
        if (filtered.length === 0) {
          await client.query('DELETE FROM inverted_index_terms WHERE term = $1', [row.term]);
        } else {
          await client.query(
            `UPDATE inverted_index_terms
             SET postings = $2::jsonb, doc_frequency = $3, updated_at = NOW()
             WHERE term = $1`,
            [row.term, JSON.stringify(filtered), filtered.length]
          );
        }
      }

      if (termPostings.length === 0) return;

      const terms = termPostings.map((tp) => tp.term);
      const existingRes = await client.query<{ term: string; postings: IPosting[] }>(
        'SELECT term, postings FROM inverted_index_terms WHERE term = ANY($1::text[])',
        [terms]
      );
      const existingMap = new Map<string, IPosting[]>();
      for (const row of existingRes.rows) {
        existingMap.set(row.term, row.postings || []);
      }

      for (const { term, posting } of termPostings) {
        const list = existingMap.get(term) ? [...existingMap.get(term)!] : [];
        list.push(posting);
        list.sort((a, b) => (a.patentId < b.patentId ? -1 : a.patentId > b.patentId ? 1 : 0));

        await client.query(
          `INSERT INTO inverted_index_terms (term, doc_frequency, postings)
           VALUES ($1, $2, $3::jsonb)
           ON CONFLICT (term) DO UPDATE SET
             doc_frequency = EXCLUDED.doc_frequency,
             postings = EXCLUDED.postings,
             updated_at = NOW()`,
          [term, list.length, JSON.stringify(list)]
        );
        updatedFrequencies.set(term, list.length);
      }
    });

    return updatedFrequencies;
  },

  async countDocuments(): Promise<number> {
    const res = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM inverted_index_terms'
    );
    return parseInt(res.rows[0]?.count || '0', 10);
  },
};

export const SearchIndexMeta = {
  findOne(filter: { buildStatus?: IndexBuildStatus } = {}): Promise<ISearchIndexMeta | null> & {
    lean: () => Promise<ISearchIndexMeta | null>;
    sort: (s?: any) => Promise<ISearchIndexMeta | null> & { lean: () => Promise<ISearchIndexMeta | null> };
  } {
    const run = async (): Promise<ISearchIndexMeta | null> => {
      const conditions: string[] = [];
      const params: any[] = [];
      if (filter.buildStatus) {
        params.push(filter.buildStatus);
        conditions.push(`build_status = $${params.length}`);
      }
      const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const res = await query(
        `SELECT * FROM search_index_metadata ${whereSql} ORDER BY build_timestamp DESC LIMIT 1`,
        params
      );
      return res.rows[0] ? hydrateMeta(res.rows[0]) : null;
    };

    const promise = run() as Promise<ISearchIndexMeta | null> & {
      lean: () => Promise<ISearchIndexMeta | null>;
      sort: (s?: any) => Promise<ISearchIndexMeta | null> & { lean: () => Promise<ISearchIndexMeta | null> };
    };
    promise.lean = () => promise;
    promise.sort = () => promise;
    return promise;
  },

  async create(data: {
    indexVersion?: string;
    buildStatus?: IndexBuildStatus;
    documentCount?: number;
    totalTerms?: number;
    buildTimestamp?: Date;
    lastBuildDurationMs?: number;
    buildError?: string;
    indexedFields?: string[];
    allPatentIds?: string[];
  }): Promise<ISearchIndexMeta> {
    const id = generateObjectIdHex();
    const res = await query(
      `INSERT INTO search_index_metadata (
        id, index_version, build_status, document_count, total_terms,
        build_timestamp, last_build_duration_ms, build_error, indexed_fields, all_patent_ids
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING *`,
      [
        id,
        data.indexVersion || '1.0.0',
        data.buildStatus || 'IDLE',
        data.documentCount ?? 0,
        data.totalTerms ?? 0,
        data.buildTimestamp || new Date(),
        data.lastBuildDurationMs ?? 0,
        data.buildError ?? null,
        JSON.stringify(data.indexedFields || []),
        JSON.stringify(data.allPatentIds || []),
      ]
    );
    return hydrateMeta(res.rows[0]);
  },
};
