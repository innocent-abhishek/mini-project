/**
 * PatentFind Deterministic Keyword Tokenizer and Normalizer
 *
 * Provides consistent, deterministic string processing for patent indexing and query processing:
 * - Lowercase conversion
 * - Punctuation and whitespace normalization
 * - Accent/diacritic stripping
 * - Removal of empty tokens
 * - Safe handling of null, undefined, and non-string values
 * - Field-specific term extraction
 */

export interface FieldTokenCount {
  [term: string]: number;
}

// Common delimiters for splitting text into word tokens
const TOKEN_SPLIT_REGEX = /[^a-z0-9]+/i;

/**
 * Normalizes a single term: lowercases, trims, and strips accents.
 */
export function normalizeTerm(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove diacritics
    .toLowerCase()
    .trim();
}

/**
 * Tokenizes arbitrary input text into an array of normalized string tokens.
 * Handles null/undefined, strips punctuation, collapses whitespace, and ignores empty tokens.
 */
export function tokenizeText(input: unknown): string[] {
  if (input === null || input === undefined) return [];

  let text = '';
  if (typeof input === 'string') {
    text = input;
  } else if (Array.isArray(input)) {
    text = input
      .filter((item) => typeof item === 'string')
      .join(' ');
  } else if (typeof input === 'number' || typeof input === 'boolean') {
    text = String(input);
  } else {
    return [];
  }

  if (!text.trim()) return [];

  // Normalize Unicode diacritics, lowercase, then split on punctuation/whitespace
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const rawTokens = normalized.split(TOKEN_SPLIT_REGEX);
  const result: string[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const t = rawTokens[i].trim();
    // Exclude empty tokens and single-character noise if needed (keep numbers and words >= 2 chars, or 1 char alphanumeric)
    if (t.length > 0) {
      result.push(t);
    }
  }

  return result;
}

/**
 * Tokenizes text and produces a frequency map (term -> count) for a field.
 */
export function computeTermFrequencies(input: unknown): FieldTokenCount {
  const tokens = tokenizeText(input);
  const tfMap: FieldTokenCount = {};

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    tfMap[t] = (tfMap[t] || 0) + 1;
  }

  return tfMap;
}

/**
 * Extracts and tokenizes all searchable fields of a normalized patent record,
 * returning a breakdown of term frequencies per field.
 */
export interface PatentDocumentTokens {
  patentId: string;
  fieldTfs: {
    title: FieldTokenCount;
    abstract: FieldTokenCount;
    inventors: FieldTokenCount;
    applicants: FieldTokenCount;
    classifications: FieldTokenCount;
    other: FieldTokenCount;
  };
  uniqueTerms: string[];
}

export function extractPatentTokens(patent: any): PatentDocumentTokens {
  const patentId = String(patent._id || patent.id);

  const titleTf = computeTermFrequencies(patent.title || patent.Title || '');
  const abstractTf = computeTermFrequencies(patent.abstract || patent.Abstract || patent.ABSTRACT || '');
  const inventorsTf = computeTermFrequencies(patent.inventors || patent.Inventors || []);
  const applicantsTf = computeTermFrequencies(patent.applicants || patent.Applicants || patent.owners || patent.Owners || []);
  
  // Classification fields: CPC and IPCR
  const cpc = patent.cpcClassifications || patent['CPC Classifications'] || [];
  const ipc = patent.ipcrClassifications || patent.ipcClassifications || patent['IPCR Classifications'] || [];
  const classificationsTf = computeTermFrequencies([...(Array.isArray(cpc) ? cpc : [cpc]), ...(Array.isArray(ipc) ? ipc : [ipc])]);

  // Other identifiers: displayKey, applicationNumber, etc.
  const displayKey = patent.displayKey || patent['Display Key'] || '';
  const appNum = patent.applicationNumber || patent['Application Number'] || '';
  const otherTf = computeTermFrequencies(`${displayKey} ${appNum}`);

  const allTermsSet = new Set<string>([
    ...Object.keys(titleTf),
    ...Object.keys(abstractTf),
    ...Object.keys(inventorsTf),
    ...Object.keys(applicantsTf),
    ...Object.keys(classificationsTf),
    ...Object.keys(otherTf),
  ]);

  return {
    patentId,
    fieldTfs: {
      title: titleTf,
      abstract: abstractTf,
      inventors: inventorsTf,
      applicants: applicantsTf,
      classifications: classificationsTf,
      other: otherTf,
    },
    uniqueTerms: Array.from(allTermsSet),
  };
}
