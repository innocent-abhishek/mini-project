import { Patent } from '../E1_DataManagement/models/Patent';
import {
  InvertedIndexTerm,
  SearchIndexMeta,
  IPosting,
} from '../E1_DataManagement/models/SearchIndex';
import { extractPatentTokens, normalizeTerm } from './tokenizer';
import { logger } from '../../shared/utils/logger';

export interface TermDictionaryEntry {
  docFrequency: number;
}

export interface TermPostingData {
  term: string;
  docFrequency: number;
  postings: IPosting[];
}

class SearchIndexService {
  private static instance: SearchIndexService;

  // In-memory Term Dictionary: term -> { docFrequency }
  private termDictionary: Map<string, TermDictionaryEntry> = new Map();

  // Complete sorted universe of indexed patent IDs (for standalone NOT & universe operations)
  private indexedPatentUniverse: string[] = [];

  // Metadata cache
  private isIndexReady = false;
  private totalIndexedDocuments = 0;
  private totalIndexedTerms = 0;
  private indexVersion = '1.0.0';
  private isBuilding = false;

  private constructor() {}

  public static getInstance(): SearchIndexService {
    if (!SearchIndexService.instance) {
      SearchIndexService.instance = new SearchIndexService();
    }
    return SearchIndexService.instance;
  }

  /**
   * Initializes the search index service:
   * Checks if a persistent index exists and is marked READY.
   * If yes, loads the term dictionary and patent universe into memory.
   * If not, the index can be built via buildIndex().
   */
  public async initialize(): Promise<void> {
    try {
      const meta = await SearchIndexMeta.findOne({
        buildStatus: 'READY',
      }).sort({ buildTimestamp: -1 }).lean();

      if (meta && meta.documentCount > 0) {
        this.totalIndexedDocuments = meta.documentCount;
        this.totalIndexedTerms = meta.totalTerms;
        this.indexVersion = meta.indexVersion;
        this.indexedPatentUniverse = meta.allPatentIds || [];

        // Preload term dictionary (terms and their document frequencies)
        logger.info(
          `[SearchIndex] Loading persistent inverted index (v${meta.indexVersion}) with ${meta.documentCount} patents and ${meta.totalTerms} terms...`
        );

        const termDocs = await InvertedIndexTerm.findDictionary();
        this.termDictionary.clear();
        for (let i = 0; i < termDocs.length; i++) {
          this.termDictionary.set(termDocs[i].term, {
            docFrequency: termDocs[i].docFrequency,
          });
        }

        this.isIndexReady = true;
        logger.info(
          `[SearchIndex] Persistent index successfully loaded into memory: ${this.termDictionary.size} terms ready for search.`
        );
      } else {
        logger.info('[SearchIndex] No READY persistent index found in database. Index build required.');
        this.isIndexReady = false;
      }
    } catch (err: any) {
      logger.error(`[SearchIndex] Error initializing search index service: ${err.message}`);
      this.isIndexReady = false;
    }
  }

  public getStatus(): {
    isReady: boolean;
    isBuilding: boolean;
    documentCount: number;
    totalTerms: number;
    indexVersion: string;
  } {
    return {
      isReady: this.isIndexReady,
      isBuilding: this.isBuilding,
      documentCount: this.totalIndexedDocuments,
      totalTerms: this.totalIndexedTerms,
      indexVersion: this.indexVersion,
    };
  }

  /**
   * Returns the entire in-memory term dictionary (for vocabulary & spelling operations).
   */
  public getTermDictionary(): Map<string, TermDictionaryEntry> {
    return this.termDictionary;
  }

  /**
   * Checks if a term exists in the dictionary and returns its document frequency.
   */
  public getTermInfo(term: string): TermDictionaryEntry | null {
    const norm = normalizeTerm(term);
    return this.termDictionary.get(norm) || null;
  }

  /**
   * Returns the complete sorted universe of active indexed patent IDs.
   */
  public getPatentUniverse(): string[] {
    return [...this.indexedPatentUniverse];
  }

  public getTotalIndexedDocuments(): number {
    return this.totalIndexedDocuments;
  }

  /**
   * Retrieves the posting list for a given normalized term.
   * Checks the in-memory dictionary first. If term does not exist, returns null immediately
   * without running a database query.
   */
  public async getPostingsForTerm(term: string): Promise<TermPostingData | null> {
    const norm = normalizeTerm(term);
    if (!this.termDictionary.has(norm)) {
      return null; // Term definitely not in index
    }

    const doc = await InvertedIndexTerm.findByTerm(norm);
    if (!doc) return null;

    return {
      term: doc.term,
      docFrequency: doc.docFrequency,
      postings: doc.postings || [],
    };
  }

  /**
   * Batch-retrieves posting lists for multiple terms.
   */
  public async getPostingsForTerms(terms: string[]): Promise<Map<string, TermPostingData>> {
    const result = new Map<string, TermPostingData>();
    const neededTerms: string[] = [];

    for (const t of terms) {
      const norm = normalizeTerm(t);
      if (norm && this.termDictionary.has(norm)) {
        neededTerms.push(norm);
      }
    }

    if (neededTerms.length === 0) return result;

    const docs = await InvertedIndexTerm.findByTerms(neededTerms);

    for (const doc of docs) {
      result.set(doc.term, {
        term: doc.term,
        docFrequency: doc.docFrequency,
        postings: doc.postings || [],
      });
    }

    return result;
  }

  /**
   * Builds the inverted index from the existing Patent records in PostgreSQL.
   * Processes documents in controlled batches, accumulates posting lists,
   * persists them to `inverted_index_terms`, and updates `search_index_metadata`.
   */
  public async buildIndex(options: { force?: boolean; batchSize?: number } = {}): Promise<{
    success: boolean;
    documentCount: number;
    totalTerms: number;
    durationMs: number;
    error?: string;
  }> {
    if (this.isBuilding) {
      throw new Error('Index build is already in progress.');
    }

    const batchSize = options.batchSize || 1000;
    const startTime = Date.now();
    this.isBuilding = true;

    // Create a new building metadata record
    const metaDoc = await SearchIndexMeta.create({
      indexVersion: this.indexVersion,
      buildStatus: 'BUILDING',
      documentCount: 0,
      totalTerms: 0,
      buildTimestamp: new Date(),
      indexedFields: [
        'title',
        'abstract',
        'inventors',
        'applicants',
        'classifications',
        'displayKey',
        'applicationNumber',
      ],
      allPatentIds: [],
    });

    try {
      logger.info('[SearchIndex] Starting controlled inverted index build...');

      // Count active documents
      const totalDocs = await Patent.countDocuments();
      logger.info(`[SearchIndex] Total active patent documents to index: ${totalDocs}`);

      // Temporary in-memory index map during build:
      // term -> Map<patentId, IPosting>
      const tempIndex = new Map<string, Map<string, IPosting>>();
      const allPatentIdsSet = new Set<string>();

      let processedCount = 0;
      let lastId: string | null = null;

      // Stream / paginate through patents in batches
      while (true) {
        const batch = await Patent.streamActiveBatch(lastId, batchSize);

        if (!batch || batch.length === 0) {
          break;
        }

        for (const rawDoc of batch) {
          const docId = String(rawDoc._id);
          allPatentIdsSet.add(docId);

          const { fieldTfs, uniqueTerms } = extractPatentTokens(rawDoc);

          for (const term of uniqueTerms) {
            let postingsMap = tempIndex.get(term);
            if (!postingsMap) {
              postingsMap = new Map<string, IPosting>();
              tempIndex.set(term, postingsMap);
            }

            const titleCount = fieldTfs.title[term] || 0;
            const abstractCount = fieldTfs.abstract[term] || 0;
            const inventorsCount = fieldTfs.inventors[term] || 0;
            const applicantsCount = fieldTfs.applicants[term] || 0;
            const classificationsCount = fieldTfs.classifications[term] || 0;
            const otherCount = fieldTfs.other[term] || 0;

            const totalTf =
              titleCount +
              abstractCount +
              inventorsCount +
              applicantsCount +
              classificationsCount +
              otherCount;

            postingsMap.set(docId, {
              patentId: docId,
              tf: {
                title: titleCount,
                abstract: abstractCount,
                inventors: inventorsCount,
                applicants: applicantsCount,
                classifications: classificationsCount,
                other: otherCount,
              },
              totalTf,
            });
          }

          lastId = docId;
          processedCount++;
        }

        logger.info(`[SearchIndex] Processed ${processedCount}/${totalDocs} patents...`);
      }

      const totalTermsCount = tempIndex.size;
      const sortedPatentIds = Array.from(allPatentIdsSet).sort();
      logger.info(
        `[SearchIndex] In-memory tokenization complete. Extracted ${totalTermsCount} unique terms across ${processedCount} patents. Writing to PostgreSQL...`
      );

      const entries = Array.from(tempIndex.entries()).map(([term, postingsMap]) => {
        // Sort postings strictly by patentId for deterministic 2-pointer merging
        const sortedPostings = Array.from(postingsMap.values()).sort((a, b) =>
          a.patentId < b.patentId ? -1 : a.patentId > b.patentId ? 1 : 0
        );
        return {
          term,
          docFrequency: sortedPostings.length,
          postings: sortedPostings,
        };
      });

      await InvertedIndexTerm.replaceAll(entries, (written, total) => {
        if (written % 5000 === 0 || written === total) {
          logger.info(`[SearchIndex] Written ${written}/${total} terms to PostgreSQL...`);
        }
      });

      const durationMs = Date.now() - startTime;

      // Mark metadata as READY
      metaDoc.buildStatus = 'READY';
      metaDoc.documentCount = processedCount;
      metaDoc.totalTerms = totalTermsCount;
      metaDoc.lastBuildDurationMs = durationMs;
      metaDoc.allPatentIds = sortedPatentIds;
      await metaDoc.save();

      // Update in-memory state
      this.termDictionary.clear();
      for (const [term, postingsMap] of tempIndex.entries()) {
        this.termDictionary.set(term, { docFrequency: postingsMap.size });
      }

      this.indexedPatentUniverse = sortedPatentIds;
      this.totalIndexedDocuments = processedCount;
      this.totalIndexedTerms = totalTermsCount;
      this.isIndexReady = true;
      this.isBuilding = false;

      logger.info(
        `[SearchIndex] Persistent inverted index built successfully in ${(durationMs / 1000).toFixed(2)}s: ${processedCount} patents, ${totalTermsCount} terms.`
      );

      return {
        success: true,
        documentCount: processedCount,
        totalTerms: totalTermsCount,
        durationMs,
      };
    } catch (err: any) {
      const durationMs = Date.now() - startTime;
      this.isBuilding = false;
      this.isIndexReady = false;

      metaDoc.buildStatus = 'FAILED';
      metaDoc.buildError = err.message;
      metaDoc.lastBuildDurationMs = durationMs;
      await metaDoc.save();

      logger.error(`[SearchIndex] Index build failed: ${err.message}`);
      return {
        success: false,
        documentCount: 0,
        totalTerms: 0,
        durationMs,
        error: err.message,
      };
    }
  }

  /**
   * Incremental maintenance: adds or updates a single patent in the index.
   */
  public async indexSinglePatent(patentDoc: any): Promise<void> {
    if (!this.isIndexReady) return;

    try {
      const docId = String(patentDoc._id);
      const { fieldTfs, uniqueTerms } = extractPatentTokens(patentDoc);

      const termPostings = uniqueTerms.map((term) => {
        const titleCount = fieldTfs.title[term] || 0;
        const abstractCount = fieldTfs.abstract[term] || 0;
        const inventorsCount = fieldTfs.inventors[term] || 0;
        const applicantsCount = fieldTfs.applicants[term] || 0;
        const classificationsCount = fieldTfs.classifications[term] || 0;
        const otherCount = fieldTfs.other[term] || 0;
        const totalTf =
          titleCount +
          abstractCount +
          inventorsCount +
          applicantsCount +
          classificationsCount +
          otherCount;

        const newPosting: IPosting = {
          patentId: docId,
          tf: {
            title: titleCount,
            abstract: abstractCount,
            inventors: inventorsCount,
            applicants: applicantsCount,
            classifications: classificationsCount,
            other: otherCount,
          },
          totalTf,
        };

        return { term, posting: newPosting };
      });

      const updatedFreqs = await InvertedIndexTerm.upsertPatentPostings(docId, termPostings);
      for (const [term, df] of updatedFreqs.entries()) {
        this.termDictionary.set(term, { docFrequency: df });
      }

      if (!this.indexedPatentUniverse.includes(docId)) {
        this.indexedPatentUniverse.push(docId);
        this.indexedPatentUniverse.sort();
        this.totalIndexedDocuments = this.indexedPatentUniverse.length;
      }
    } catch (err: any) {
      logger.error(`[SearchIndex] Error indexing single patent ${patentDoc._id}: ${err.message}`);
    }
  }

  /**
   * Incremental maintenance: removes a patent from the index upon deletion.
   */
  public async removePatentFromIndex(patentId: string): Promise<void> {
    if (!this.isIndexReady) return;

    try {
      const docId = String(patentId);
      await InvertedIndexTerm.removePatentPostings(docId);

      this.indexedPatentUniverse = this.indexedPatentUniverse.filter((id) => id !== docId);
      this.totalIndexedDocuments = this.indexedPatentUniverse.length;
    } catch (err: any) {
      logger.error(`[SearchIndex] Error removing patent ${patentId} from index: ${err.message}`);
    }
  }
}

export const searchIndexService = SearchIndexService.getInstance();
