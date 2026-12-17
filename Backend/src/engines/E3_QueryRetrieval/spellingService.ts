/**
 * PatentFind Deterministic Spelling Detection & Correction Suggestion Service
 *
 * Implements conventional, deterministic spell-checking for patent searches:
 * - Vocabulary generated from patent search index terms (titles, abstracts, etc.)
 * - Damerau-Levenshtein distance (handling insertions, deletions, substitutions, and transpositions)
 * - Length-bucketed indexing for high-performance sub-millisecond candidate lookup
 * - Ranking by edit distance (primary), same first-letter bonus (secondary), and document frequency (tertiary)
 * - Preserves Boolean operators (AND, OR, NOT), parentheses, quotes, punctuation, and whitespace
 * - Excludes structured values (containing numbers or codes) and short terms (<= 2 chars)
 * - Case preservation (TitleCase, UPPERCASE, lowercase)
 * - Strict deterministic logic: NO AI, NO ML, NO LLMs, NO external APIs
 */

import { InvertedIndexTerm } from '../E1_DataManagement/models/SearchIndex';
import { searchIndexService } from '../E2_IndexingMapping/indexService';
import { logger } from '../../shared/utils/logger';

export interface WordCorrection {
  original: string;
  corrected: string;
  distance: number;
  docFrequency: number;
  similarity: number;
}

export interface SpellingCorrectionResult {
  hasCorrection: boolean;
  originalQuery: string;
  correctedQuery: string;
  corrections: WordCorrection[];
}

export interface VocabularyEntry {
  term: string;
  docFrequency: number;
}

const BOOLEAN_OPERATORS = new Set(['AND', 'OR', 'NOT']);

/**
 * Calculates Damerau-Levenshtein distance between source and target strings.
 * Includes insertion, deletion, substitution, and transposition of adjacent characters.
 */
export function damerauLevenshtein(
  source: string,
  target: string,
  maxDist: number = 2
): number {
  const sLen = source.length;
  const tLen = target.length;

  if (Math.abs(sLen - tLen) > maxDist) {
    return maxDist + 1;
  }

  const d: number[][] = [];
  for (let i = 0; i <= sLen + 1; i++) {
    d[i] = [];
    for (let j = 0; j <= tLen + 1; j++) {
      d[i][j] = 0;
    }
  }

  const maxSource = sLen + tLen;
  d[0][0] = maxSource;
  for (let i = 0; i <= sLen; i++) {
    d[i + 1][0] = maxSource;
    d[i + 1][1] = i;
  }
  for (let j = 0; j <= tLen; j++) {
    d[0][j + 1] = maxSource;
    d[1][j + 1] = j;
  }

  const da: Record<string, number> = {};

  for (let i = 1; i <= sLen; i++) {
    let db = 0;
    for (let j = 1; j <= tLen; j++) {
      const i1 = da[target[j - 1]] || 0;
      const j1 = db;
      let cost = 1;
      if (source[i - 1] === target[j - 1]) {
        cost = 0;
        db = j;
      }

      d[i + 1][j + 1] = Math.min(
        d[i][j] + cost, // substitution / match
        d[i + 1][j] + 1, // insertion
        d[i][j + 1] + 1, // deletion
        d[i1][j1] + (i - i1 - 1) + 1 + (j - j1 - 1) // transposition
      );
    }
    da[source[i - 1]] = i;
  }

  return d[sLen + 1][tLen + 1];
}

/**
 * Preserves the casing pattern of the original word on the corrected replacement.
 */
function matchCasing(original: string, replacement: string): string {
  if (original === original.toUpperCase() && original.length > 1) {
    return replacement.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1).toLowerCase();
  }
  return replacement.toLowerCase();
}

export class SpellingService {
  private static instance: SpellingService;

  // In-memory lookup: term -> docFrequency
  private vocabulary: Map<string, number> = new Map();

  // Bucketed vocabulary by term length for fast bounded scanning
  private wordsByLength: Map<number, VocabularyEntry[]> = new Map();

  // Query cache to prevent redundant recalculations during typing
  private queryCache: Map<string, SpellingCorrectionResult> = new Map();
  private readonly maxCacheSize = 2000;

  private isReady = false;

  private constructor() { }

  public static getInstance(): SpellingService {
    if (!SpellingService.instance) {
      SpellingService.instance = new SpellingService();
    }
    return SpellingService.instance;
  }

  /**
   * Initializes the vocabulary from SearchIndexService or database.
   */
  public async initialize(customVocab?: VocabularyEntry[]): Promise<void> {
    try {
      this.vocabulary.clear();
      this.wordsByLength.clear();
      this.queryCache.clear();

      if (customVocab && customVocab.length > 0) {
        this.loadEntries(customVocab);
        this.isReady = true;
        return;
      }

      // Check if SearchIndexService already loaded termDictionary
      const indexTerms = searchIndexService.getTermDictionary();
      if (indexTerms && indexTerms.size > 0) {
        const entries: VocabularyEntry[] = [];
        for (const [term, entry] of indexTerms.entries()) {
          entries.push({ term, docFrequency: entry.docFrequency });
        }
        this.loadEntries(entries);
        this.isReady = true;
        logger.info(
          `[SpellingService] Vocabulary initialized with ${this.vocabulary.size} terms from search index.`
        );
        return;
      }

      // Fallback: load directly from InvertedIndexTerm table
      const docs = await InvertedIndexTerm.findDictionary();

      if (docs && docs.length > 0) {
        this.loadEntries(docs as VocabularyEntry[]);
        this.isReady = true;
        logger.info(
          `[SpellingService] Vocabulary initialized with ${this.vocabulary.size} terms from database.`
        );
      } else {
        logger.info('[SpellingService] No inverted index terms found for vocabulary.');
        this.isReady = false;
      }
    } catch (err: any) {
      logger.error(`[SpellingService] Initialization failed: ${err.message}`);
      this.isReady = false;
    }
  }

  private loadEntries(entries: VocabularyEntry[]): void {
    for (let i = 0; i < entries.length; i++) {
      const { term, docFrequency } = entries[i];
      if (!term || term.length < 2) continue;
      const lower = term.toLowerCase().trim();
      this.vocabulary.set(lower, docFrequency);

      const len = lower.length;
      let bucket = this.wordsByLength.get(len);
      if (!bucket) {
        bucket = [];
        this.wordsByLength.set(len, bucket);
      }
      bucket.push({ term: lower, docFrequency });
    }
  }

  /**
   * Returns whether vocabulary is populated and ready.
   */
  public isInitialized(): boolean {
    return this.isReady && this.vocabulary.size > 0;
  }

  /**
   * Returns current vocabulary size.
   */
  public getVocabularySize(): number {
    return this.vocabulary.size;
  }

  /**
   * Checks a single word and returns the best correction candidate if misspelled.
   * If the word is correctly spelled or cannot be reliably corrected, returns null.
   */
  public correctWord(rawWord: string): WordCorrection | null {
    if (!rawWord || rawWord.length < 3) {
      return null;
    }

    // Structured identifiers with digits (e.g. US12345, H01L, 2024) are not spellchecked
    if (/\d/.test(rawWord)) {
      return null;
    }

    const lower = rawWord.toLowerCase();

    // If word is already recognized in patent vocabulary, no correction needed
    if (this.vocabulary.has(lower)) {
      return null;
    }

    const wLen = lower.length;
    // For words of length 3-4, max distance is 1 (to avoid unrelated over-correction)
    // For words of length 5+, max distance is 2
    const maxDist = wLen <= 4 ? 1 : 2;

    const minBucket = Math.max(2, wLen - maxDist);
    const maxBucket = wLen + maxDist;

    interface Candidate {
      term: string;
      dist: number;
      df: number;
      sameFirst: boolean;
      similarity: number;
    }

    const candidates: Candidate[] = [];

    for (let l = minBucket; l <= maxBucket; l++) {
      const bucket = this.wordsByLength.get(l);
      if (!bucket) continue;

      for (let i = 0; i < bucket.length; i++) {
        const item = bucket[i];
        const dist = damerauLevenshtein(lower, item.term, maxDist);

        if (dist <= maxDist) {
          const maxLen = Math.max(wLen, item.term.length);
          const similarity = (maxLen - dist) / maxLen;

          // Similarity threshold: must be at least 65% similar
          if (similarity >= 0.65) {
            candidates.push({
              term: item.term,
              dist,
              df: item.docFrequency,
              sameFirst: lower[0] === item.term[0],
              similarity,
            });
          }
        }
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    // Rank candidates:
    // 1. Lower edit distance (dist 1 strictly takes precedence over dist 2)
    // 2. Matching first letter bonus
    // 3. Higher document frequency (more common patent term)
    // 4. Lexicographical order (deterministic tie-break)
    candidates.sort((a, b) => {
      if (a.dist !== b.dist) return a.dist - b.dist;
      if (a.sameFirst !== b.sameFirst) return a.sameFirst ? -1 : 1;
      if (a.df !== b.df) return b.df - a.df;
      return a.term.localeCompare(b.term);
    });

    const best = candidates[0];
    const matchedReplacement = matchCasing(rawWord, best.term);

    // If candidate resolved to original word itself, no change
    if (matchedReplacement.toLowerCase() === rawWord.toLowerCase()) {
      return null;
    }

    return {
      original: rawWord,
      corrected: matchedReplacement,
      distance: best.dist,
      docFrequency: best.df,
      similarity: best.similarity,
    };
  }

  /**
   * Checks an entire query (normal keyword or Boolean expression) and generates
   * spelling correction suggestions directly preserving query syntax.
   */
  public checkQuery(query: string): SpellingCorrectionResult {
    const trimmed = (query || '').trim();

    if (!trimmed || trimmed.length < 3) {
      return {
        hasCorrection: false,
        originalQuery: query,
        correctedQuery: query,
        corrections: [],
      };
    }

    // Check cache
    const cached = this.queryCache.get(trimmed);
    if (cached) {
      return cached;
    }

    // If vocabulary is empty, try on-demand reload from searchIndexService
    if (this.vocabulary.size === 0) {
      const indexTerms = searchIndexService.getTermDictionary();
      if (indexTerms && indexTerms.size > 0) {
        const entries: VocabularyEntry[] = [];
        for (const [term, entry] of indexTerms.entries()) {
          entries.push({ term, docFrequency: entry.docFrequency });
        }
        this.loadEntries(entries);
        this.isReady = true;
      }
    }

    // Tokenize while preserving structure: words vs non-word delimiters (whitespace, punctuation, parentheses, quotes)
    const tokenRegex = /([A-Za-z0-9_-]+)|([^A-Za-z0-9_-]+)/g;
    const tokens = trimmed.match(tokenRegex) || [];

    const corrections: WordCorrection[] = [];
    const correctedTokens: string[] = [];

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];

      // If token is an alphabetic word
      if (/^[A-Za-z]+$/.test(token)) {
        // Boolean operators (AND, OR, NOT) must NEVER be modified
        if (BOOLEAN_OPERATORS.has(token.toUpperCase())) {
          correctedTokens.push(token);
          continue;
        }

        const correction = this.correctWord(token);
        if (correction) {
          corrections.push(correction);
          correctedTokens.push(correction.corrected);
        } else {
          correctedTokens.push(token);
        }
      } else {
        // Delimiter, number, or punctuation token — preserve untouched
        correctedTokens.push(token);
      }
    }

    const correctedQuery = correctedTokens.join('');
    const hasCorrection = corrections.length > 0 && correctedQuery.trim() !== trimmed;

    const result: SpellingCorrectionResult = {
      hasCorrection,
      originalQuery: trimmed,
      correctedQuery: hasCorrection ? correctedQuery : trimmed,
      corrections,
    };

    // Cache result
    if (this.queryCache.size >= this.maxCacheSize) {
      // Clear oldest entries
      const firstKeys = this.queryCache.keys();
      for (let k = 0; k < 200; k++) {
        const next = firstKeys.next();
        if (next.done) break;
        this.queryCache.delete(next.value);
      }
    }
    this.queryCache.set(trimmed, result);

    return result;
  }
}

export const spellingService = SpellingService.getInstance();
