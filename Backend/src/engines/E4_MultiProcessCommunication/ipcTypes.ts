/**
 * PatentFind Multi-Process Search — IPC Message Type Definitions
 *
 * Defines the structured message contracts between the parent backend process
 * and child worker processes spawned via child_process.fork().
 *
 * Design rules:
 *  - Workers send ONLY patent IDs, scores, and matched terms — NOT full documents.
 *  - Parent hydrates full documents from MongoDB after receiving worker response.
 *  - Every request carries a unique requestId so responses are matched correctly
 *    even when multiple requests are in-flight.
 */

import { OptimalSearchMetrics } from '../E3_QueryRetrieval/searchService';

// ─────────────────────────────────────────────
// Messages sent FROM parent TO worker
// ─────────────────────────────────────────────

/** All filter and query parameters passed to a worker search job */
export interface IpcSearchRequest {
  requestId: string;
  query?: string;
  page?: number;
  limit?: number;
  sort?: string;
  // Bibliographic filters
  jurisdiction?: string;
  publicationYear?: number;
  minYear?: number;
  maxYear?: number;
  applicant?: string;
  inventor?: string;
  cpc?: string;
  ipcr?: string;
  legalStatus?: string;
  documentType?: string;
  fullText?: string | boolean;
  fromDate?: string;
  toDate?: string;
  applicationFromDate?: string;
  applicationToDate?: string;
  applicationNumber?: string;
  publicationNumber?: string;
  priorityNumber?: string;
  assignee?: string;
}

/** Wrapper for messages the parent sends to a worker */
export type ParentToWorkerMessage =
  | { type: 'SEARCH_REQUEST'; payload: IpcSearchRequest }
  | { type: 'SHUTDOWN' };

// ─────────────────────────────────────────────
// Messages sent FROM worker TO parent
// ─────────────────────────────────────────────

/** Serialisable result data returned by a worker (no Mongoose documents) */
export interface IpcSearchResultData {
  /** Ranked list of patent MongoDB ObjectId strings */
  patentIds: string[];
  /** patentId → TF-IDF score */
  scores: Record<string, number>;
  /** patentId → matched positive terms */
  matchedTerms: Record<string, string[]>;
  total: number;
  positiveTerms: string[];
  metrics: OptimalSearchMetrics;
}

/** Full worker response (success or failure) */
export interface IpcSearchResponse {
  requestId: string;
  success: boolean;
  error?: string;
  data?: IpcSearchResultData;
}

/** All message types a worker may send to the parent */
export type WorkerToParentMessage =
  | { type: 'WORKER_READY' }
  | { type: 'SEARCH_RESPONSE'; payload: IpcSearchResponse }
  | { type: 'WORKER_ERROR'; error: string };
