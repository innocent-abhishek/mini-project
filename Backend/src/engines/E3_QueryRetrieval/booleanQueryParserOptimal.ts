/**
 * PatentFind Optimal Boolean Query Parser & Evaluator
 *
 * Implements a complete recursive descent parser with precedence:
 * 1. Parentheses (...)
 * 2. NOT
 * 3. AND (including implicit AND between adjacent search terms)
 * 4. OR
 *
 * Special query forms handled:
 * - "solar" -> TERM
 * - "solar battery" -> solar AND battery (implicit AND)
 * - "solar AND battery" -> AND
 * - "solar OR battery" -> OR
 * - "solar AND NOT battery" -> AND_NOT (difference)
 * - "solar NOT battery" -> solar AND NOT battery
 * - "(solar OR wind) AND battery" -> grouped expression
 * - "solar AND (battery OR storage)" -> grouped expression
 * - "NOT battery" -> complement of battery relative to indexed patent universe
 */

import { normalizeTerm } from '../E2_IndexingMapping/tokenizer';
import {
  intersectPostings,
  unionPostings,
  differencePostings,
  multiTermIntersect,
} from '../E2_IndexingMapping/postingListOps';

export type TokenType = 'TERM' | 'AND' | 'OR' | 'NOT' | 'LPAREN' | 'RPAREN' | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}

export type ASTNode =
  | { type: 'TERM'; term: string }
  | { type: 'AND'; left: ASTNode; right: ASTNode }
  | { type: 'OR'; left: ASTNode; right: ASTNode }
  | { type: 'NOT'; operand: ASTNode };

export interface QueryValidationResult {
  isValid: boolean;
  error?: string;
  ast?: ASTNode;
  positiveTerms: string[];
}

export class BooleanTokenizer {
  private input: string;
  private cursor = 0;

  constructor(input: string) {
    this.input = input.trim();
  }

  public tokenize(): { tokens: Token[]; error?: string } {
    const tokens: Token[] = [];
    const len = this.input.length;

    while (this.cursor < len) {
      const ch = this.input[this.cursor];

      // Skip whitespace
      if (/\s/.test(ch)) {
        this.cursor++;
        continue;
      }

      // Parentheses
      if (ch === '(') {
        tokens.push({ type: 'LPAREN', value: '(', position: this.cursor });
        this.cursor++;
        continue;
      }

      if (ch === ')') {
        tokens.push({ type: 'RPAREN', value: ')', position: this.cursor });
        this.cursor++;
        continue;
      }

      // Quoted string term
      if (ch === '"' || ch === "'") {
        const quote = ch;
        const start = this.cursor;
        this.cursor++; // Skip opening quote
        let phrase = '';
        while (this.cursor < len && this.input[this.cursor] !== quote) {
          phrase += this.input[this.cursor];
          this.cursor++;
        }
        if (this.cursor >= len) {
          return { tokens, error: `Unclosed quote starting at position ${start}` };
        }
        this.cursor++; // Skip closing quote
        const norm = normalizeTerm(phrase);
        if (norm) {
          tokens.push({ type: 'TERM', value: norm, position: start });
        }
        continue;
      }

      // Word / Term / Operator
      const start = this.cursor;
      let word = '';
      while (
        this.cursor < len &&
        !/\s/.test(this.input[this.cursor]) &&
        this.input[this.cursor] !== '(' &&
        this.input[this.cursor] !== ')' &&
        this.input[this.cursor] !== '"' &&
        this.input[this.cursor] !== "'"
      ) {
        word += this.input[this.cursor];
        this.cursor++;
      }

      const upper = word.toUpperCase();
      if (upper === 'AND') {
        tokens.push({ type: 'AND', value: 'AND', position: start });
      } else if (upper === 'OR') {
        tokens.push({ type: 'OR', value: 'OR', position: start });
      } else if (upper === 'NOT') {
        tokens.push({ type: 'NOT', value: 'NOT', position: start });
      } else {
        const norm = normalizeTerm(word);
        if (norm) {
          tokens.push({ type: 'TERM', value: norm, position: start });
        }
      }
    }

    tokens.push({ type: 'EOF', value: '', position: this.cursor });
    return { tokens };
  }
}

/**
 * Inserts implicit AND tokens:
 * - between two adjacent TERMs: `solar battery` -> `solar AND battery`
 * - between TERM and LPAREN: `solar (wind OR battery)` -> `solar AND (wind OR battery)`
 * - between RPAREN and TERM: `(solar OR wind) battery` -> `(solar OR wind) AND battery`
 * - between RPAREN and LPAREN: `(solar) (battery)` -> `(solar) AND (battery)`
 * - between TERM and NOT: `solar NOT battery` -> `solar AND NOT battery`
 * - between RPAREN and NOT: `(solar) NOT battery` -> `(solar) AND NOT battery`
 */
function insertImplicitAnds(rawTokens: Token[]): Token[] {
  const result: Token[] = [];

  for (let i = 0; i < rawTokens.length; i++) {
    const current = rawTokens[i];
    result.push(current);

    if (i < rawTokens.length - 1) {
      const next = rawTokens[i + 1];

      const currentCanEndOperand =
        current.type === 'TERM' || current.type === 'RPAREN';
      const nextCanStartOperand =
        next.type === 'TERM' || next.type === 'LPAREN' || next.type === 'NOT';

      if (currentCanEndOperand && nextCanStartOperand) {
        result.push({
          type: 'AND',
          value: 'AND',
          position: current.position + current.value.length,
        });
      }
    }
  }

  return result;
}

export class BooleanParser {
  private tokens: Token[];
  private cursor = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private current(): Token {
    return this.tokens[this.cursor] || { type: 'EOF', value: '', position: -1 };
  }

  private consume(expected?: TokenType): Token {
    const tok = this.current();
    if (expected && tok.type !== expected) {
      throw new Error(
        `Syntax Error: Expected ${expected} at position ${tok.position}, found ${tok.type}`
      );
    }
    this.cursor++;
    return tok;
  }

  public parse(): ASTNode {
    if (this.current().type === 'EOF') {
      throw new Error('Empty query provided.');
    }

    const ast = this.parseOrExpression();

    if (this.current().type !== 'EOF') {
      throw new Error(
        `Unexpected token ${this.current().type} ('${this.current().value}') at position ${this.current().position}`
      );
    }

    return ast;
  }

  // OR has lowest precedence: expr OR expr
  private parseOrExpression(): ASTNode {
    let left = this.parseAndExpression();

    while (this.current().type === 'OR') {
      this.consume('OR');
      const right = this.parseAndExpression();
      left = { type: 'OR', left, right };
    }

    return left;
  }

  // AND has higher precedence than OR: expr AND expr
  private parseAndExpression(): ASTNode {
    let left = this.parseUnaryExpression();

    while (this.current().type === 'AND') {
      this.consume('AND');
      const right = this.parseUnaryExpression();
      left = { type: 'AND', left, right };
    }

    return left;
  }

  // NOT has higher precedence than AND: NOT expr
  private parseUnaryExpression(): ASTNode {
    if (this.current().type === 'NOT') {
      this.consume('NOT');
      const operand = this.parseUnaryExpression();
      return { type: 'NOT', operand };
    }

    return this.parsePrimary();
  }

  // Primary: TERM or ( expr )
  private parsePrimary(): ASTNode {
    const tok = this.current();

    if (tok.type === 'TERM') {
      this.consume('TERM');
      return { type: 'TERM', term: tok.value };
    }

    if (tok.type === 'LPAREN') {
      this.consume('LPAREN');
      const expr = this.parseOrExpression();
      this.consume('RPAREN');
      return expr;
    }

    throw new Error(
      `Unexpected token '${tok.value || tok.type}' at position ${tok.position}. Expected search term or '('`
    );
  }
}

/**
 * Collects all positive (non-negated) terms from the AST for relevance scoring.
 */
export function extractPositiveTerms(ast: ASTNode, isNegated = false): string[] {
  switch (ast.type) {
    case 'TERM':
      return isNegated ? [] : [ast.term];
    case 'AND':
    case 'OR':
      return [
        ...extractPositiveTerms(ast.left, isNegated),
        ...extractPositiveTerms(ast.right, isNegated),
      ];
    case 'NOT':
      return extractPositiveTerms(ast.operand, !isNegated);
  }
}

/**
 * Validates and parses a Boolean query string into an AST.
 */
export function parseAndValidateQuery(queryString: string): QueryValidationResult {
  const trimmed = queryString ? queryString.trim() : '';
  if (!trimmed) {
    return {
      isValid: false,
      error: 'Search query cannot be empty.',
      positiveTerms: [],
    };
  }

  try {
    const tokenizer = new BooleanTokenizer(trimmed);
    const { tokens, error: tokenizeError } = tokenizer.tokenize();
    if (tokenizeError) {
      return { isValid: false, error: tokenizeError, positiveTerms: [] };
    }

    // Insert implicit ANDs
    const preparedTokens = insertImplicitAnds(tokens);

    const parser = new BooleanParser(preparedTokens);
    const ast = parser.parse();
    const positiveTerms = Array.from(new Set(extractPositiveTerms(ast)));

    return {
      isValid: true,
      ast,
      positiveTerms,
    };
  } catch (err: any) {
    return {
      isValid: false,
      error: err.message || 'Invalid query expression.',
      positiveTerms: [],
    };
  }
}

/**
 * Evaluates the AST using sorted posting list operations and document frequency optimization.
 */
export async function evaluateAST(
  ast: ASTNode,
  getPostings: (term: string) => Promise<string[]>,
  universe: string[]
): Promise<string[]> {
  switch (ast.type) {
    case 'TERM': {
      const postings = await getPostings(ast.term);
      return postings || [];
    }

    case 'AND': {
      // Evaluate both sides
      const [leftPostings, rightPostings] = await Promise.all([
        evaluateAST(ast.left, getPostings, universe),
        evaluateAST(ast.right, getPostings, universe),
      ]);

      // Optimization: intersect with smaller list first
      return multiTermIntersect([leftPostings, rightPostings]);
    }

    case 'OR': {
      const [leftPostings, rightPostings] = await Promise.all([
        evaluateAST(ast.left, getPostings, universe),
        evaluateAST(ast.right, getPostings, universe),
      ]);

      return unionPostings(leftPostings, rightPostings);
    }

    case 'NOT': {
      const operandPostings = await evaluateAST(ast.operand, getPostings, universe);
      // Standalone NOT or nested NOT: complement relative to active indexed universe
      return differencePostings(universe, operandPostings);
    }
  }
}
