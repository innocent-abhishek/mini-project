import {
  tokenizeText,
  normalizeTerm,
  computeTermFrequencies,
  extractPatentTokens,
} from '../../engines/E2_IndexingMapping/tokenizer';

describe('Patent Search Tokenizer & Normalizer Tests', () => {
  test('converts input text to lowercase tokens', () => {
    const tokens = tokenizeText('SOLAR PANEL Battery System');
    expect(tokens).toEqual(['solar', 'panel', 'battery', 'system']);
  });

  test('handles punctuation, delimiters, and irregular whitespace consistently', () => {
    const tokens = tokenizeText('  method,  system:   and/or apparatus; (photovoltaic-cell). ');
    expect(tokens).toEqual([
      'method',
      'system',
      'and',
      'or',
      'apparatus',
      'photovoltaic',
      'cell',
    ]);
  });

  test('normalizes diacritics and accents', () => {
    const tokens = tokenizeText('Résolution élégante über café');
    expect(tokens).toEqual(['resolution', 'elegante', 'uber', 'cafe']);
  });

  test('safely handles empty strings, null, and undefined values', () => {
    expect(tokenizeText('')).toEqual([]);
    expect(tokenizeText('    ')).toEqual([]);
    expect(tokenizeText(null)).toEqual([]);
    expect(tokenizeText(undefined)).toEqual([]);
    expect(tokenizeText({})).toEqual([]);
  });

  test('computes accurate term frequencies for duplicate words', () => {
    const tf = computeTermFrequencies('solar cell and solar battery with solar panel');
    expect(tf['solar']).toBe(3);
    expect(tf['cell']).toBe(1);
    expect(tf['battery']).toBe(1);
    expect(tf['panel']).toBe(1);
  });

  test('extracts and attributes terms across multiple patent fields', () => {
    const mockPatent = {
      _id: '6aec18b94e179520bb6e6a2e',
      title: 'Solar Inverter Control',
      abstract: 'A method for solar inverter control using battery backup.',
      inventors: ['Dr. Ramesh Kumar', 'John Doe'],
      applicants: ['SolarTech Energy Corp'],
      cpcClassifications: ['H02J 7/00'],
      displayKey: 'US 9876543 B2',
    };

    const extracted = extractPatentTokens(mockPatent);
    expect(extracted.patentId).toBe('6aec18b94e179520bb6e6a2e');
    expect(extracted.fieldTfs.title['solar']).toBe(1);
    expect(extracted.fieldTfs.abstract['solar']).toBe(1);
    expect(extracted.fieldTfs.inventors['ramesh']).toBe(1);
    expect(extracted.fieldTfs.applicants['solartech']).toBe(1);
    expect(extracted.uniqueTerms).toContain('solar');
    expect(extracted.uniqueTerms).toContain('inverter');
    expect(extracted.uniqueTerms).toContain('battery');
  });
});
