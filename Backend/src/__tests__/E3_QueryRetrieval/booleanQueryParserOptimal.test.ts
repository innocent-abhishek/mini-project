import {
  parseAndValidateQuery,
  evaluateAST,
  BooleanTokenizer,
  BooleanParser,
} from '../../engines/E3_QueryRetrieval/booleanQueryParserOptimal';

describe('Optimal Boolean Query Parser & Evaluator Tests', () => {
  describe('Tokenizer & Parser Precedence', () => {
    test('parses single term', () => {
      const res = parseAndValidateQuery('solar');
      expect(res.isValid).toBe(true);
      expect(res.ast).toEqual({ type: 'TERM', term: 'solar' });
      expect(res.positiveTerms).toEqual(['solar']);
    });

    test('parses implicit AND between adjacent terms ("solar battery")', () => {
      const res = parseAndValidateQuery('solar battery');
      expect(res.isValid).toBe(true);
      expect(res.ast).toEqual({
        type: 'AND',
        left: { type: 'TERM', term: 'solar' },
        right: { type: 'TERM', term: 'battery' },
      });
      expect(res.positiveTerms).toEqual(['solar', 'battery']);
    });

    test('respects explicit AND, OR, and NOT', () => {
      const res = parseAndValidateQuery('solar AND battery OR wind');
      expect(res.isValid).toBe(true);
      // AND has higher precedence than OR, so (solar AND battery) OR wind
      expect(res.ast).toEqual({
        type: 'OR',
        left: {
          type: 'AND',
          left: { type: 'TERM', term: 'solar' },
          right: { type: 'TERM', term: 'battery' },
        },
        right: { type: 'TERM', term: 'wind' },
      });
    });

    test('handles parentheses overriding operator precedence', () => {
      const res = parseAndValidateQuery('(solar OR wind) AND battery');
      expect(res.isValid).toBe(true);
      expect(res.ast).toEqual({
        type: 'AND',
        left: {
          type: 'OR',
          left: { type: 'TERM', term: 'solar' },
          right: { type: 'TERM', term: 'wind' },
        },
        right: { type: 'TERM', term: 'battery' },
      });
      expect(res.positiveTerms).toContain('solar');
      expect(res.positiveTerms).toContain('wind');
      expect(res.positiveTerms).toContain('battery');
    });

    test('interprets "solar NOT battery" as "solar AND NOT battery"', () => {
      const res = parseAndValidateQuery('solar NOT battery');
      expect(res.isValid).toBe(true);
      expect(res.ast).toEqual({
        type: 'AND',
        left: { type: 'TERM', term: 'solar' },
        right: { type: 'NOT', operand: { type: 'TERM', term: 'battery' } },
      });
      expect(res.positiveTerms).toEqual(['solar']);
    });

    test('parses standalone NOT ("NOT battery")', () => {
      const res = parseAndValidateQuery('NOT battery');
      expect(res.isValid).toBe(true);
      expect(res.ast).toEqual({
        type: 'NOT',
        operand: { type: 'TERM', term: 'battery' },
      });
      expect(res.positiveTerms).toEqual([]);
    });

    test('rejects empty query with informative error', () => {
      const res = parseAndValidateQuery('   ');
      expect(res.isValid).toBe(false);
      expect(res.error).toMatch(/empty/i);
    });

    test('rejects unbalanced parentheses with informative error', () => {
      const res = parseAndValidateQuery('(solar AND battery');
      expect(res.isValid).toBe(false);
    });
  });

  describe('AST Evaluation against Posting Lists', () => {
    const universe = ['1', '2', '3', '4', '5'];
    const mockPostings: Record<string, string[]> = {
      solar: ['1', '2', '3'],
      battery: ['2', '3', '4'],
      wind: ['4', '5'],
    };

    const getPostings = async (term: string) => mockPostings[term] || [];

    test('evaluates AND expression correctly', async () => {
      const { ast } = parseAndValidateQuery('solar AND battery');
      const result = await evaluateAST(ast!, getPostings, universe);
      expect(result).toEqual(['2', '3']);
    });

    test('evaluates OR expression correctly', async () => {
      const { ast } = parseAndValidateQuery('solar OR wind');
      const result = await evaluateAST(ast!, getPostings, universe);
      expect(result).toEqual(['1', '2', '3', '4', '5']);
    });

    test('evaluates NOT expression correctly (solar NOT battery)', async () => {
      const { ast } = parseAndValidateQuery('solar NOT battery');
      const result = await evaluateAST(ast!, getPostings, universe);
      // solar: [1, 2, 3], NOT battery: [1, 5] -> intersection: [1]
      expect(result).toEqual(['1']);
    });

    test('evaluates grouped expression ((solar OR wind) AND battery)', async () => {
      const { ast } = parseAndValidateQuery('(solar OR wind) AND battery');
      const result = await evaluateAST(ast!, getPostings, universe);
      // solar OR wind: [1, 2, 3, 4, 5] AND battery [2, 3, 4] -> [2, 3, 4]
      expect(result).toEqual(['2', '3', '4']);
    });
  });
});
