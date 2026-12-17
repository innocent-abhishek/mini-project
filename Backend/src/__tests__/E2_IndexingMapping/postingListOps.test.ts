import {
  intersectPostings,
  unionPostings,
  differencePostings,
  multiTermIntersect,
  multiTermUnion,
} from '../../engines/E2_IndexingMapping/postingListOps';

describe('Sorted Posting-List Operations Tests', () => {
  const listA = ['10', '20', '30', '40', '50'];
  const listB = ['20', '40', '60', '80'];
  const listC = ['40', '50', '60'];

  describe('Intersection (AND)', () => {
    test('returns exact intersection of two sorted lists via two-pointer merge', () => {
      expect(intersectPostings(listA, listB)).toEqual(['20', '40']);
    });

    test('returns empty array when there are no common elements', () => {
      expect(intersectPostings(['1', '2'], ['3', '4'])).toEqual([]);
    });

    test('handles empty inputs correctly', () => {
      expect(intersectPostings([], listA)).toEqual([]);
      expect(intersectPostings(listA, [])).toEqual([]);
      expect(intersectPostings([], [])).toEqual([]);
    });

    test('handles identical lists and subsets', () => {
      expect(intersectPostings(listA, listA)).toEqual(listA);
      expect(intersectPostings(listA, ['20', '30'])).toEqual(['20', '30']);
    });
  });

  describe('Union (OR)', () => {
    test('merges two sorted lists preserving order with no duplicates', () => {
      expect(unionPostings(listA, listB)).toEqual([
        '10',
        '20',
        '30',
        '40',
        '50',
        '60',
        '80',
      ]);
    });

    test('handles empty inputs correctly', () => {
      expect(unionPostings([], listA)).toEqual(listA);
      expect(unionPostings(listA, [])).toEqual(listA);
      expect(unionPostings([], [])).toEqual([]);
    });

    test('handles identical lists without duplicating IDs', () => {
      expect(unionPostings(listA, listA)).toEqual(listA);
    });
  });

  describe('Difference (NOT: A \\ B)', () => {
    test('returns IDs present in listA but absent from listB', () => {
      expect(differencePostings(listA, listB)).toEqual(['10', '30', '50']);
    });

    test('returns all elements of listA if listB is disjoint', () => {
      expect(differencePostings(listA, ['99', '100'])).toEqual(listA);
    });

    test('returns empty array when listA is a subset of listB', () => {
      expect(differencePostings(['20', '40'], listA)).toEqual([]);
    });

    test('handles empty inputs correctly', () => {
      expect(differencePostings([], listB)).toEqual([]);
      expect(differencePostings(listA, [])).toEqual(listA);
    });
  });

  describe('Multi-Term Optimization', () => {
    test('multiTermIntersect sorts by ascending length first and returns common IDs', () => {
      // listA has 5, listB has 4, listC has 3
      const result = multiTermIntersect([listA, listB, listC]);
      expect(result).toEqual(['40']);
    });

    test('early exits when intermediate intersection becomes empty', () => {
      const disjoint = ['999'];
      const result = multiTermIntersect([listA, disjoint, listB]);
      expect(result).toEqual([]);
    });

    test('multiTermUnion merges multiple lists preserving sort and uniqueness', () => {
      const result = multiTermUnion([['1', '3'], ['2', '4'], ['3', '5']]);
      expect(result).toEqual(['1', '2', '3', '4', '5']);
    });
  });
});
