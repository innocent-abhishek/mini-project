/**
 * PatentFind Optimal Search Engine
 *
 * Combines:
 * 1. Tokenization & Normalization
 * 2. Inverted Index Retrieval & Hash-Map Dictionary Lookup
 * 3. Linear Two-Pointer Sorted Posting List Operations (AND, OR, NOT)
 * 4. Multi-Term Document-Frequency Optimization
 * 5. Full Boolean Query Parsing & AST Evaluation
 * 6. TF-IDF Relevance Scoring with Field Weighting
 * 7. Bibliographic & Legal Status Filter Application
 * 8. Deterministic Tie-breaking, Pagination, and Record Normalization
 * 9. Lightweight Instrumentation for Performance Benchmarking
 */

import { searchIndexService } from '../E2_IndexingMapping/indexService';
import {
  parseAndValidateQuery,
  evaluateAST,
} from './booleanQueryParserOptimal';
import {
  rankCandidates,
  TermPostingEntry,
  DEFAULT_FIELD_WEIGHTS,
} from './ranking';
import { Patent } from '../E1_DataManagement/models/Patent';
import { normalizePatentDoc } from '../E5_PatentSearchAPI/controllers/patentController';

export interface OptimalSearchOptions {
  query?: string;
  page?: number;
  limit?: number;
  sort?: string;
  // Filters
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
  skipDocFetch?: boolean;
}

export interface OptimalSearchMetrics {
  queryProcessingTimeMs: number;
  postingLookupTimeMs: number;
  postingEntriesProcessed: number;
  candidatePatentCount: number;
  filterTimeMs: number;
  scoringTimeMs: number;
  docFetchTimeMs: number;
  totalTimeMs: number;
  searchEngine: 'OPTIMAL';
}

export interface OptimalSearchResult {
  success: boolean;
  message?: string;
  data?: {
    patents: any[];
    patentIds?: string[];
    scores?: Record<string, number>;
    matchedTerms?: Record<string, string[]>;
    total: number;
    page: number;
    limit: number;
    pages: number;
    positiveTerms: string[];
    metrics: OptimalSearchMetrics;
  };
}

export class OptimalSearchEngine {
  public static async search(options: OptimalSearchOptions): Promise<OptimalSearchResult> {
    const totalStartTime = Date.now();
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const skip = (page - 1) * limit;

    // Check if inverted index is initialized and ready
    const indexStatus = searchIndexService.getStatus();
    if (!indexStatus.isReady) {
      // Attempt auto-initialization in case it hasn't run yet
      await searchIndexService.initialize();
      const updatedStatus = searchIndexService.getStatus();
      if (!updatedStatus.isReady) {
        return {
          success: false,
          message:
            'The optimized patent search index is currently building or has not been built yet. Please build the index first.',
        };
      }
    }

    const rawQuery = (options.query || '').trim();

    // 1. Query Parsing & Validation
    const qpStartTime = Date.now();
    let candidatePatentIds: string[] = [];
    let positiveTerms: string[] = [];

    let postingLookupTimeMs = 0;
    let postingEntriesProcessed = 0;

    if (rawQuery) {
      const valResult = parseAndValidateQuery(rawQuery);
      if (!valResult.isValid || !valResult.ast) {
        return {
          success: false,
          message: valResult.error || 'Invalid query syntax.',
        };
      }

      positiveTerms = valResult.positiveTerms;

      // 2. Fetch postings for all terms in AST
      const plStartTime = Date.now();
      const termsInQuery = new Set<string>();
      const collectTerms = (node: any) => {
        if (!node) return;
        if (node.type === 'TERM') termsInQuery.add(node.term);
        if (node.left) collectTerms(node.left);
        if (node.right) collectTerms(node.right);
        if (node.operand) collectTerms(node.operand);
      };
      collectTerms(valResult.ast);

      const postingsMap = await searchIndexService.getPostingsForTerms(
        Array.from(termsInQuery)
      );

      for (const entry of postingsMap.values()) {
        postingEntriesProcessed += entry.postings.length;
      }
      postingLookupTimeMs = Date.now() - plStartTime;

      // 3. Boolean AST Evaluation using sorted posting lists
      const universe = searchIndexService.getPatentUniverse();
      const getPostings = async (term: string): Promise<string[]> => {
        const data = postingsMap.get(term);
        if (!data || !data.postings) return [];
        return data.postings.map((p) => p.patentId);
      };

      candidatePatentIds = await evaluateAST(valResult.ast, getPostings, universe);
    } else {
      // No search text provided — candidate set is entire universe
      candidatePatentIds = searchIndexService.getPatentUniverse();
    }

    const candidatePatentCount = candidatePatentIds.length;

    // Early exit if Boolean matching produced 0 candidates
    if (candidatePatentCount === 0) {
      const totalTimeMs = Date.now() - totalStartTime;
      return {
        success: true,
        data: {
          patents: [],
          patentIds: [],
          scores: {},
          matchedTerms: {},
          total: 0,
          page,
          limit,
          pages: 1,
          positiveTerms,
          metrics: {
            queryProcessingTimeMs: Date.now() - qpStartTime,
            postingLookupTimeMs,
            postingEntriesProcessed,
            candidatePatentCount: 0,
            filterTimeMs: 0,
            scoringTimeMs: 0,
            docFetchTimeMs: 0,
            totalTimeMs,
            searchEngine: 'OPTIMAL',
          },
        },
      };
    }

    // 4. Apply Database Filters (jurisdiction, dates, legal status, IPC, etc.)
    const filterStartTime = Date.now();
    const filteredCandidateIds = await Patent.filterCandidateIds(candidatePatentIds, {
      jurisdiction: options.jurisdiction,
      publicationYear: options.publicationYear,
      minYear: options.minYear,
      maxYear: options.maxYear,
      applicant: options.applicant,
      assignee: options.assignee,
      inventor: options.inventor,
      cpc: options.cpc,
      ipcr: options.ipcr,
      legalStatus: options.legalStatus,
      documentType: options.documentType,
      fullText: options.fullText,
      fromDate: options.fromDate,
      toDate: options.toDate,
      applicationFromDate: options.applicationFromDate,
      applicationToDate: options.applicationToDate,
      applicationNumber: options.applicationNumber,
      publicationNumber: options.publicationNumber,
      priorityNumber: options.priorityNumber,
    });
    const filterTimeMs = Date.now() - filterStartTime;

    const filteredTotal = filteredCandidateIds.length;
    if (filteredTotal === 0) {
      const totalTimeMs = Date.now() - totalStartTime;
      return {
        success: true,
        data: {
          patents: [],
          patentIds: [],
          scores: {},
          matchedTerms: {},
          total: 0,
          page,
          limit,
          pages: 1,
          positiveTerms,
          metrics: {
            queryProcessingTimeMs: Date.now() - qpStartTime,
            postingLookupTimeMs,
            postingEntriesProcessed,
            candidatePatentCount,
            filterTimeMs,
            scoringTimeMs: 0,
            docFetchTimeMs: 0,
            totalTimeMs,
            searchEngine: 'OPTIMAL',
          },
        },
      };
    }

    // 5. TF-IDF Relevance Scoring & Ranking
    const scoringStartTime = Date.now();
    let sortedCandidateIds: string[] = [];
    const scoreMap = new Map<string, { score: number; matchedTerms: string[] }>();

    if (positiveTerms.length > 0) {
      // Fetch posting details for scoring
      const scoringTermsPostings = await searchIndexService.getPostingsForTerms(
        positiveTerms
      );
      const termPostingsMap = new Map<string, TermPostingEntry>();

      for (const term of positiveTerms) {
        const postingData = scoringTermsPostings.get(term);
        const postingsMap = new Map<string, any>();
        if (postingData) {
          for (const p of postingData.postings) {
            postingsMap.set(p.patentId, p);
          }
        }
        termPostingsMap.set(term, {
          term,
          docFrequency: postingData ? postingData.docFrequency : 0,
          postingsMap,
        });
      }

      const totalIndexedDocs = searchIndexService.getTotalIndexedDocuments();
      const scoredCandidates = rankCandidates(
        filteredCandidateIds,
        positiveTerms,
        termPostingsMap,
        totalIndexedDocs,
        DEFAULT_FIELD_WEIGHTS
      );

      for (const sc of scoredCandidates) {
        scoreMap.set(sc.patentId, {
          score: sc.score,
          matchedTerms: sc.matchedTerms,
        });
      }

      sortedCandidateIds = scoredCandidates.map((sc) => sc.patentId);
    } else {
      sortedCandidateIds = filteredCandidateIds;
    }
    const scoringTimeMs = Date.now() - scoringStartTime;

    // 6. Pagination Slice
    const pageCandidateIds = sortedCandidateIds.slice(skip, skip + limit);
    const totalPages = Math.ceil(filteredTotal / limit) || 1;

    // If skipDocFetch is requested (e.g. child worker computing IDs + scores only)
    if (options.skipDocFetch) {
      const scoresRecord: Record<string, number> = {};
      const matchedTermsRecord: Record<string, string[]> = {};
      for (const id of pageCandidateIds) {
        const info = scoreMap.get(id);
        scoresRecord[id] = info ? info.score : 0;
        matchedTermsRecord[id] = info ? info.matchedTerms : [];
      }
      const totalTimeMs = Date.now() - totalStartTime;
      return {
        success: true,
        data: {
          patents: [],
          patentIds: pageCandidateIds,
          scores: scoresRecord,
          matchedTerms: matchedTermsRecord,
          total: filteredTotal,
          page,
          limit,
          pages: totalPages,
          positiveTerms,
          metrics: {
            queryProcessingTimeMs: Date.now() - qpStartTime,
            postingLookupTimeMs,
            postingEntriesProcessed,
            candidatePatentCount,
            filterTimeMs,
            scoringTimeMs,
            docFetchTimeMs: 0,
            totalTimeMs,
            searchEngine: 'OPTIMAL',
          },
        },
      };
    }

    // 7. Retrieve Full Normalized Patent Documents from PostgreSQL
    const docFetchStartTime = Date.now();
    const fetchedDocs = await Patent.findByIds(pageCandidateIds);

    // Re-order fetched docs strictly matching pageCandidateIds ranking order
    const docsById = new Map<string, any>();
    for (const d of fetchedDocs) {
      docsById.set(String(d._id), d);
    }

    const patents = pageCandidateIds
      .map((id) => {
        const raw = docsById.get(id);
        if (!raw) return null;
        const normalized = normalizePatentDoc(raw);
        const scoringInfo = scoreMap.get(id);
        return {
          ...normalized,
          score: scoringInfo ? scoringInfo.score : 0,
          matchedTerms: scoringInfo ? scoringInfo.matchedTerms : [],
        };
      })
      .filter(Boolean);

    const docFetchTimeMs = Date.now() - docFetchStartTime;
    const totalTimeMs = Date.now() - totalStartTime;

    return {
      success: true,
      data: {
        patents,
        total: filteredTotal,
        page,
        limit,
        pages: totalPages,
        positiveTerms,
        metrics: {
          queryProcessingTimeMs: Date.now() - qpStartTime,
          postingLookupTimeMs,
          postingEntriesProcessed,
          candidatePatentCount,
          filterTimeMs,
          scoringTimeMs,
          docFetchTimeMs,
          totalTimeMs,
          searchEngine: 'OPTIMAL',
        },
      },
    };
  }
}
