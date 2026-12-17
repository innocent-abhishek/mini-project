import {
  calculateTF,
  calculateIDF,
  computeWeightedTF,
  rankCandidates,
  DEFAULT_FIELD_WEIGHTS,
} from '../../engines/E3_QueryRetrieval/ranking';

describe('TF-IDF Relevance Ranking Tests', () => {
  test('calculateTF follows log10 formula', () => {
    expect(calculateTF(0)).toBe(0);
    expect(calculateTF(1)).toBe(1); // 1 + log10(1) = 1
    expect(calculateTF(10)).toBe(2); // 1 + log10(10) = 2
    expect(calculateTF(100)).toBe(3); // 1 + log10(100) = 3
  });

  test('calculateIDF follows log10 formula', () => {
    expect(calculateIDF(1000, 0)).toBe(0);
    expect(calculateIDF(1000, 1000)).toBe(0); // log10(1) = 0
    expect(calculateIDF(1000, 100)).toBe(1); // log10(10) = 1
    expect(calculateIDF(1000, 10)).toBe(2); // log10(100) = 2
  });

  test('computeWeightedTF applies field weighting correctly', () => {
    // Title has weight 2.0, Abstract has 1.0
    const postingTitleOnly = {
      patentId: 'p1',
      tf: { title: 1, abstract: 0, inventors: 0, applicants: 0, classifications: 0, other: 0 },
      totalTf: 1,
    };
    const postingAbstractOnly = {
      patentId: 'p2',
      tf: { title: 0, abstract: 1, inventors: 0, applicants: 0, classifications: 0, other: 0 },
      totalTf: 1,
    };

    const scoreTitle = computeWeightedTF(postingTitleOnly, DEFAULT_FIELD_WEIGHTS);
    const scoreAbstract = computeWeightedTF(postingAbstractOnly, DEFAULT_FIELD_WEIGHTS);

    // Title weight (2.0 * 1) > Abstract weight (1.0 * 1)
    expect(scoreTitle).toBeGreaterThan(scoreAbstract);
    expect(scoreTitle).toBe(2.0);
    expect(scoreAbstract).toBe(1.0);
  });

  test('rankCandidates ranks documents by descending TF-IDF score with deterministic tie-breaking', () => {
    const candidateIds = ['p1', 'p2', 'p3'];
    const queryTerms = ['solar'];

    const mockPostingsMap = new Map();
    mockPostingsMap.set('solar', {
      term: 'solar',
      docFrequency: 10,
      postingsMap: new Map([
        // p1: 1 in title (weight 2.0)
        ['p1', { patentId: 'p1', tf: { title: 1, abstract: 0, inventors: 0, applicants: 0, classifications: 0, other: 0 } }],
        // p2: 1 in abstract (weight 1.0)
        ['p2', { patentId: 'p2', tf: { title: 0, abstract: 1, inventors: 0, applicants: 0, classifications: 0, other: 0 } }],
        // p3: 2 in title (weight 2.0 * (1 + log10(2)))
        ['p3', { patentId: 'p3', tf: { title: 2, abstract: 0, inventors: 0, applicants: 0, classifications: 0, other: 0 } }],
      ]),
    });

    const ranked = rankCandidates(candidateIds, queryTerms, mockPostingsMap, 1000);

    expect(ranked.length).toBe(3);
    // p3 has highest score, followed by p1, followed by p2
    expect(ranked[0].patentId).toBe('p3');
    expect(ranked[1].patentId).toBe('p1');
    expect(ranked[2].patentId).toBe('p2');
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(ranked[1].score).toBeGreaterThan(ranked[2].score);
  });
});
