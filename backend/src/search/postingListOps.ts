/**
 * PatentFind Sorted Posting-List Operations
 *
 * Implements linear-time, two-pointer algorithms for:
 * - Intersection (AND): Two-pointer merge algorithm
 * - Union (OR): Two-pointer sorted merge algorithm
 * - Difference (NOT): Two-pointer set difference (A \ B)
 * - Multi-term AND optimization: Intersects posting lists in ascending order of document frequency
 *
 * All functions assume inputs are strictly sorted lists of unique string IDs (e.g. hex ObjectIds).
 * Outputs are guaranteed to be sorted with zero duplicate IDs.
 */

/**
 * Compares two string IDs lexicographically.
 * Returns < 0 if a < b, 0 if a === b, > 0 if a > b.
 */
function compareIds(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Two-pointer Intersection (AND).
 * Returns only patent IDs present in both posting lists.
 * Time complexity: O(len(listA) + len(listB)).
 */
export function intersectPostings(listA: string[], listB: string[]): string[] {
  if (!listA || listA.length === 0 || !listB || listB.length === 0) {
    return [];
  }

  const result: string[] = [];
  let i = 0;
  let j = 0;
  const lenA = listA.length;
  const lenB = listB.length;

  while (i < lenA && j < lenB) {
    const cmp = compareIds(listA[i], listB[j]);
    if (cmp === 0) {
      // Both match
      result.push(listA[i]);
      i++;
      j++;
    } else if (cmp < 0) {
      i++;
    } else {
      j++;
    }
  }

  return result;
}

/**
 * Two-pointer Union (OR).
 * Returns all unique patent IDs present in either posting list, sorted with no duplicates.
 * Time complexity: O(len(listA) + len(listB)).
 */
export function unionPostings(listA: string[], listB: string[]): string[] {
  if (!listA || listA.length === 0) return listB ? [...listB] : [];
  if (!listB || listB.length === 0) return [...listA];

  const result: string[] = [];
  let i = 0;
  let j = 0;
  const lenA = listA.length;
  const lenB = listB.length;

  while (i < lenA && j < lenB) {
    const cmp = compareIds(listA[i], listB[j]);
    if (cmp === 0) {
      result.push(listA[i]);
      i++;
      j++;
    } else if (cmp < 0) {
      result.push(listA[i]);
      i++;
    } else {
      result.push(listB[j]);
      j++;
    }
  }

  while (i < lenA) {
    result.push(listA[i]);
    i++;
  }

  while (j < lenB) {
    result.push(listB[j]);
    j++;
  }

  return result;
}

/**
 * Two-pointer Difference (NOT: listA \ listB).
 * Returns patent IDs present in listA but absent from listB.
 * Time complexity: O(len(listA) + len(listB)).
 */
export function differencePostings(listA: string[], listB: string[]): string[] {
  if (!listA || listA.length === 0) return [];
  if (!listB || listB.length === 0) return [...listA];

  const result: string[] = [];
  let i = 0;
  let j = 0;
  const lenA = listA.length;
  const lenB = listB.length;

  while (i < lenA && j < lenB) {
    const cmp = compareIds(listA[i], listB[j]);
    if (cmp === 0) {
      // Excluded: present in both
      i++;
      j++;
    } else if (cmp < 0) {
      // Present in A, not yet in B
      result.push(listA[i]);
      i++;
    } else {
      // Advanced past element in B
      j++;
    }
  }

  // Any remaining elements in A were not in B
  while (i < lenA) {
    result.push(listA[i]);
    i++;
  }

  return result;
}

/**
 * Multi-Term AND Optimization:
 * Given an array of posting lists, sorts them by ascending length (document frequency)
 * and iteratively intersects starting with the smallest candidate list first.
 * Early exit occurs immediately if any intermediate intersection becomes empty.
 */
export function multiTermIntersect(postingLists: string[][]): string[] {
  if (!postingLists || postingLists.length === 0) return [];
  if (postingLists.length === 1) return [...postingLists[0]];

  // If any list is empty, intersection is guaranteed to be empty
  for (let k = 0; k < postingLists.length; k++) {
    if (!postingLists[k] || postingLists[k].length === 0) {
      return [];
    }
  }

  // Sort lists by ascending length (document frequency)
  const sortedLists = [...postingLists].sort((a, b) => a.length - b.length);

  let current = sortedLists[0];
  for (let k = 1; k < sortedLists.length; k++) {
    current = intersectPostings(current, sortedLists[k]);
    if (current.length === 0) {
      return []; // Early exit
    }
  }

  return current;
}

/**
 * Multi-Term OR:
 * Sequentially merges multiple posting lists.
 */
export function multiTermUnion(postingLists: string[][]): string[] {
  if (!postingLists || postingLists.length === 0) return [];
  if (postingLists.length === 1) return [...postingLists[0]];

  let current: string[] = [];
  for (let k = 0; k < postingLists.length; k++) {
    current = unionPostings(current, postingLists[k]);
  }

  return current;
}
