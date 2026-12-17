import {
  SpellingService,
  damerauLevenshtein,
  VocabularyEntry,
} from '../../engines/E3_QueryRetrieval/spellingService';

describe('Spelling Detection & Correction Service Tests', () => {
  let spellingService: SpellingService;

  const testVocabulary: VocabularyEntry[] = [
    { term: 'solar', docFrequency: 124 },
    { term: 'sole', docFrequency: 25 },
    { term: 'battery', docFrequency: 100 },
    { term: 'bakery', docFrequency: 1 },
    { term: 'renewable', docFrequency: 26 },
    { term: 'energy', docFrequency: 411 },
    { term: 'semiconductor', docFrequency: 48 },
    { term: 'technology', docFrequency: 568 },
    { term: 'photovoltaic', docFrequency: 28 },
    { term: 'panel', docFrequency: 132 },
    { term: 'efficiency', docFrequency: 303 },
    { term: 'cell', docFrequency: 2381 },
    { term: 'storage', docFrequency: 296 },
    { term: 'device', docFrequency: 1500 },
    { term: 'system', docFrequency: 3000 },
    { term: 'apparatus', docFrequency: 800 },
    { term: 'method', docFrequency: 2500 },
    { term: 'graphene', docFrequency: 75 },
    { term: 'carbon', docFrequency: 200 },
    { term: 'nanotube', docFrequency: 60 },
  ];

  beforeAll(async () => {
    spellingService = SpellingService.getInstance();
    await spellingService.initialize(testVocabulary);
  });

  describe('Damerau-Levenshtein String Distance', () => {
    test('returns 0 for identical strings', () => {
      expect(damerauLevenshtein('solar', 'solar')).toBe(0);
      expect(damerauLevenshtein('battery', 'battery')).toBe(0);
    });

    test('detects single insertion, deletion, and substitution (dist 1)', () => {
      expect(damerauLevenshtein('solr', 'solar')).toBe(1); // insertion of 'a'
      expect(damerauLevenshtein('pannel', 'panel')).toBe(1); // deletion of 'n'
      expect(damerauLevenshtein('semiconducter', 'semiconductor')).toBe(1); // substitution 'e' -> 'o'
    });

    test('detects adjacent character transposition as distance 1', () => {
      expect(damerauLevenshtein('solra', 'solar')).toBe(1); // 'ra' -> 'ar'
      expect(damerauLevenshtein('tehc', 'tech')).toBe(1); // 'hc' -> 'ch'
    });

    test('prunes early when distance exceeds maxDist', () => {
      expect(damerauLevenshtein('solr', 'completelyunrelated', 2)).toBeGreaterThan(2);
    });
  });

  describe('Normal Keyword Searches (No Boolean Operators)', () => {
    test('corrects single-word search: solr -> solar', () => {
      const res = spellingService.checkQuery('solr');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('solar');
      expect(res.corrections[0].corrected).toBe('solar');
    });

    test('corrects single-word search: batery -> battery', () => {
      const res = spellingService.checkQuery('batery');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('battery');
    });

    test('corrects phrase: renewble energy -> renewable energy', () => {
      const res = spellingService.checkQuery('renewble energy');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('renewable energy');
    });

    test('corrects phrase: semiconducter technology -> semiconductor technology', () => {
      const res = spellingService.checkQuery('semiconducter technology');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('semiconductor technology');
    });

    test('corrects phrase: photovoltic cell -> photovoltaic cell', () => {
      const res = spellingService.checkQuery('photovoltic cell');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('photovoltaic cell');
    });

    test('corrects phrase: solar pannel efficiency -> solar panel efficiency', () => {
      const res = spellingService.checkQuery('solar pannel efficiency');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('solar panel efficiency');
    });

    test('corrects phrase: renewble energy storage -> renewable energy storage', () => {
      const res = spellingService.checkQuery('renewble energy storage');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('renewable energy storage');
    });

    test('corrects multiple misspelled words: renewble batery technology -> renewable battery technology', () => {
      const res = spellingService.checkQuery('renewble batery technology');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('renewable battery technology');
      expect(res.corrections.length).toBe(2);
      expect(res.corrections[0].corrected).toBe('renewable');
      expect(res.corrections[1].corrected).toBe('battery');
    });

    test('does NOT display unnecessary suggestion for already correctly spelled query', () => {
      const res = spellingService.checkQuery('solar panel efficiency');
      expect(res.hasCorrection).toBe(false);
      expect(res.correctedQuery).toBe('solar panel efficiency');
      expect(res.corrections.length).toBe(0);
    });
  });

  describe('Boolean Query Compatibility', () => {
    test('preserves AND operator: solr AND battery -> solar AND battery', () => {
      const res = spellingService.checkQuery('solr AND battery');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('solar AND battery');
    });

    test('preserves OR operator: renewble OR photovoltaic -> renewable OR photovoltaic', () => {
      const res = spellingService.checkQuery('renewble OR photovoltaic');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('renewable OR photovoltaic');
    });

    test('preserves parentheses and nested expressions: (solr AND batery) OR semiconductor', () => {
      const res = spellingService.checkQuery('(solr AND batery) OR semiconductor');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('(solar AND battery) OR semiconductor');
    });

    test('preserves NOT operator: solar AND NOT batery -> solar AND NOT battery', () => {
      const res = spellingService.checkQuery('solar AND NOT batery');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('solar AND NOT battery');
    });

    test('does not modify Boolean operators even if lowercased in query', () => {
      const res = spellingService.checkQuery('solr and battery');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('solar and battery');
    });
  });

  describe('Case Preservation', () => {
    test('preserves ALL CAPS: SOLR -> SOLAR', () => {
      const res = spellingService.checkQuery('SOLR');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('SOLAR');
    });

    test('preserves Title Case: Solr -> Solar', () => {
      const res = spellingService.checkQuery('Solr');
      expect(res.hasCorrection).toBe(true);
      expect(res.correctedQuery).toBe('Solar');
    });
  });

  describe('Exclusions and Edge Cases', () => {
    test('does not alter structured patent numbers with digits', () => {
      const res = spellingService.checkQuery('US11234567');
      expect(res.hasCorrection).toBe(false);
    });

    test('does not alter short abbreviations (<= 2 chars)', () => {
      const res = spellingService.checkQuery('AB OR US');
      expect(res.hasCorrection).toBe(false);
    });

    test('does not alter numbers', () => {
      const res = spellingService.checkQuery('2024');
      expect(res.hasCorrection).toBe(false);
    });

    test('does not suggest correction for empty or whitespace query', () => {
      expect(spellingService.checkQuery('').hasCorrection).toBe(false);
      expect(spellingService.checkQuery('   ').hasCorrection).toBe(false);
    });

    test('does not suggest unrelated words for gibberish', () => {
      const res = spellingService.checkQuery('xyzqwerty123');
      expect(res.hasCorrection).toBe(false);
    });
  });
});
