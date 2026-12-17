/**
 * PatentFind TF-IDF-Based Relevance Ranking
 *
 * Implements deterministic TF-IDF relevance scoring with field weighting:
 *
 * Formulas:
 * TF(t, d, field) = 1 + log10(count)  if count > 0, else 0
 * IDF(t) = log10(N / DF(t))           if DF(t) > 0, else 0
 *
 * Configurable Field Weights:
 * - Title: 2.0
 * - Abstract: 1.0
 * - Inventor: 0.5
 * - Applicant/Assignee: 0.5
 * - Classifications (IPC/CPC): 0.5
 * - Other identifiers: 0.2
 *
 * Tie-breaking: Deterministic secondary sort by patentId.
 */

import { IPosting } from '../E1_DataManagement/models/SearchIndex';

export interface FieldWeights {
  title: number;
  abstract: number;
  inventors: number;
  applicants: number;
  classifications: number;
  other: number;
}

export const DEFAULT_FIELD_WEIGHTS: FieldWeights = {
  title: 2.0,
  abstract: 1.0,
  inventors: 0.5,
  applicants: 0.5,
  classifications: 0.5,
  other: 0.2,
};

export interface ScoredPatentCandidate {
  patentId: string;
  score: number;
  matchedTerms: string[];
}

/**
 * Calculates log10-based TF for a term count.
 */
export function calculateTF(count: number): number {
  if (!count || count <= 0) return 0;
  return 1 + Math.log10(count);
}

/**
 * Calculates log10-based IDF for a term.
 */
export function calculateIDF(totalDocs: number, docFrequency: number): number {
  if (!totalDocs || totalDocs <= 0 || !docFrequency || docFrequency <= 0) return 0;
  const ratio = totalDocs / docFrequency;
  return Math.max(0, Math.log10(ratio));
}

/**
 * Computes field-weighted TF for a posting item.
 */
export function computeWeightedTF(posting: IPosting, weights: FieldWeights = DEFAULT_FIELD_WEIGHTS): number {
  const tf = posting.tf || {
    title: 0,
    abstract: 0,
    inventors: 0,
    applicants: 0,
    classifications: 0,
    other: 0,
  };

  const titleTF = calculateTF(tf.title);
  const abstractTF = calculateTF(tf.abstract);
  const inventorsTF = calculateTF(tf.inventors);
  const applicantsTF = calculateTF(tf.applicants);
  const classificationsTF = calculateTF(tf.classifications);
  const otherTF = calculateTF(tf.other);

  return (
    weights.title * titleTF +
    weights.abstract * abstractTF +
    weights.inventors * inventorsTF +
    weights.applicants * applicantsTF +
    weights.classifications * classificationsTF +
    weights.other * otherTF
  );
}

export interface TermPostingEntry {
  term: string;
  docFrequency: number;
  postingsMap: Map<string, IPosting>; // patentId -> IPosting
}

/**
 * Scores and ranks candidate patent IDs using the positive terms of the query.
 *
 * @param candidatePatentIds List of patent IDs that passed Boolean matching.
 * @param queryTerms Array of normalized positive search terms.
 * @param termPostingsMap Map of term -> { docFrequency, postingsMap }
 * @param totalIndexedDocs Total number of patents in the search index (N).
 * @param weights Field weights for scoring.
 * @returns Sorted array of candidate patents by descending score, with deterministic tie-breaking.
 */
export function rankCandidates(
  candidatePatentIds: string[],
  queryTerms: string[],
  termPostingsMap: Map<string, TermPostingEntry>,
  totalIndexedDocs: number,
  weights: FieldWeights = DEFAULT_FIELD_WEIGHTS
): ScoredPatentCandidate[] {
  if (!candidatePatentIds || candidatePatentIds.length === 0) {
    return [];
  }

  // Pre-calculate IDF for each query term
  const idfMap = new Map<string, number>();
  for (const term of queryTerms) {
    const entry = termPostingsMap.get(term);
    const df = entry ? entry.docFrequency : 0;
    idfMap.set(term, calculateIDF(totalIndexedDocs, df));
  }

  const scored: ScoredPatentCandidate[] = [];

  for (let i = 0; i < candidatePatentIds.length; i++) {
    const patentId = candidatePatentIds[i];
    let totalScore = 0;
    const matchedTerms: string[] = [];

    for (const term of queryTerms) {
      const entry = termPostingsMap.get(term);
      if (!entry) continue;

      const posting = entry.postingsMap.get(patentId);
      if (posting) {
        matchedTerms.push(term);
        const idf = idfMap.get(term) || 0;
        const weightedTF = computeWeightedTF(posting, weights);
        totalScore += idf * weightedTF;
      }
    }

    scored.push({
      patentId,
      score: Number(totalScore.toFixed(5)),
      matchedTerms,
    });
  }

  // Sort descending by score; tie-break deterministically by patentId string
  scored.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    return a.patentId < b.patentId ? -1 : a.patentId > b.patentId ? 1 : 0;
  });

  return scored;
}
