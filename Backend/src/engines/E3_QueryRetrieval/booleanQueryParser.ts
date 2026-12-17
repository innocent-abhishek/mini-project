/**
 * Boolean Query Parser for PatentFind
 *
 * Parses a Boolean search expression string containing AND, OR, NOT operators
 * and parentheses into a MongoDB-compatible $and/$or/$nor query object.
 *
 * Supported syntax:
 *   solar AND battery
 *   solar OR wind energy
 *   NOT coal
 *   (solar OR wind) AND NOT coal
 *   "lithium ion" AND battery
 *
 * Maps each token against the specified fields (defaults to title + abstract +
 * applicants + inventors when no field scope is given).
 */

export type BooleanQueryField =
  | 'all'
  | 'title'
  | 'abstract'
  | 'inventor'
  | 'applicant'
  | 'ipc';

// Build field-specific $or clauses for a single term
function buildTermClause(term: string, field: BooleanQueryField): object {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const r = new RegExp(escaped, 'i');

  switch (field) {
    case 'title':
      return { $or: [{ title: r }, { Title: r }] };
    case 'abstract':
      return { $or: [{ abstract: r }, { Abstract: r }, { ABSTRACT: r }] };
    case 'inventor':
      return { $or: [{ inventors: r }, { Inventors: r }] };
    case 'applicant':
      return { $or: [{ applicants: r }, { Applicants: r }] };
    case 'ipc':
      return { $or: [{ ipcClassifications: r }, { ipcrClassifications: r }, { 'IPCR Classifications': r }] };
    case 'all':
    default:
      return {
        $or: [
          { title: r },
          { Title: r },
          { abstract: r },
          { Abstract: r },
          { applicants: r },
          { Applicants: r },
          { inventors: r },
          { Inventors: r },
          { displayKey: r },
          { 'Display Key': r },
        ],
      };
  }
}

// Token types
type Token =
  | { type: 'TERM'; value: string }
  | { type: 'AND' }
  | { type: 'OR' }
  | { type: 'NOT' }
  | { type: 'LPAREN' }
  | { type: 'RPAREN' };

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = input.trim();

  while (i < s.length) {
    // Skip whitespace
    if (/\s/.test(s[i])) {
      i++;
      continue;
    }

    // Quoted term
    if (s[i] === '"' || s[i] === "'") {
      const quote = s[i];
      i++;
      let term = '';
      while (i < s.length && s[i] !== quote) {
        term += s[i++];
      }
      if (i < s.length) i++; // closing quote
      if (term) tokens.push({ type: 'TERM', value: term.trim() });
      continue;
    }

    // Parentheses
    if (s[i] === '(') {
      tokens.push({ type: 'LPAREN' });
      i++;
      continue;
    }
    if (s[i] === ')') {
      tokens.push({ type: 'RPAREN' });
      i++;
      continue;
    }

    // Read a word
    let word = '';
    while (i < s.length && !/[\s()"]/.test(s[i])) {
      word += s[i++];
    }

    if (!word) {
      i++;
      continue;
    }

    const upper = word.toUpperCase();
    if (upper === 'AND') {
      tokens.push({ type: 'AND' });
    } else if (upper === 'OR') {
      tokens.push({ type: 'OR' });
    } else if (upper === 'NOT') {
      tokens.push({ type: 'NOT' });
    } else {
      tokens.push({ type: 'TERM', value: word });
    }
  }

  return tokens;
}

/**
 * Recursive descent parser for Boolean expressions.
 *
 * Grammar (precedence: NOT > AND > OR):
 *   expr   := or_expr
 *   or_expr  := and_expr (OR and_expr)*
 *   and_expr := not_expr (AND not_expr)*
 *   not_expr := NOT not_expr | primary
 *   primary  := TERM | LPAREN expr RPAREN
 */
class BooleanParser {
  private tokens: Token[];
  private pos: number;
  private field: BooleanQueryField;

  constructor(tokens: Token[], field: BooleanQueryField) {
    this.tokens = tokens;
    this.pos = 0;
    this.field = field;
  }

  private peek(): Token | null {
    return this.pos < this.tokens.length ? this.tokens[this.pos] : null;
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parse(): object | null {
    if (this.tokens.length === 0) return null;
    const result = this.parseOr();
    return result;
  }

  private parseOr(): object | null {
    let left = this.parseAnd();

    while (this.peek()?.type === 'OR') {
      this.consume(); // eat OR
      const right = this.parseAnd();
      if (left && right) {
        left = { $or: [left, right] };
      } else {
        left = left || right;
      }
    }

    return left;
  }

  private parseAnd(): object | null {
    let left = this.parseNot();

    while (this.peek()?.type === 'AND') {
      this.consume(); // eat AND
      const right = this.parseNot();
      if (left && right) {
        left = { $and: [left, right] };
      } else {
        left = left || right;
      }
    }

    // Implicit AND: two consecutive terms/groups without an explicit operator
    while (
      this.peek() !== null &&
      this.peek()?.type !== 'OR' &&
      this.peek()?.type !== 'AND' &&
      this.peek()?.type !== 'RPAREN'
    ) {
      const right = this.parseNot();
      if (left && right) {
        left = { $and: [left, right] };
      } else {
        left = left || right;
      }
    }

    return left;
  }

  private parseNot(): object | null {
    if (this.peek()?.type === 'NOT') {
      this.consume(); // eat NOT
      const operand = this.parsePrimary();
      if (operand) {
        return { $nor: [operand] };
      }
      return null;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): object | null {
    const tok = this.peek();
    if (!tok) return null;

    if (tok.type === 'LPAREN') {
      this.consume(); // eat (
      const inner = this.parseOr();
      if (this.peek()?.type === 'RPAREN') {
        this.consume(); // eat )
      }
      return inner;
    }

    if (tok.type === 'TERM') {
      this.consume();
      return buildTermClause(tok.value, this.field);
    }

    // Skip unexpected tokens
    this.consume();
    return null;
  }
}

/**
 * Parse a Boolean query string into a MongoDB query object.
 *
 * Returns null if the input is empty or not a Boolean expression
 * (i.e. contains no AND/OR/NOT operators and no parens), indicating
 * the caller should fall back to its normal multi-word search logic.
 *
 * Returns a MongoDB query object ({$and: [...]} | {$or: [...]} etc.) otherwise.
 */
export function parseBooleanQuery(
  input: string,
  field: BooleanQueryField = 'all'
): object | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const tokens = tokenize(trimmed);
  if (tokens.length === 0) return null;

  // Detect if it looks like a Boolean expression
  const hasBooleanOp = tokens.some(
    (t) => t.type === 'AND' || t.type === 'OR' || t.type === 'NOT' || t.type === 'LPAREN'
  );

  if (!hasBooleanOp) {
    // Not Boolean — caller should use its normal search path
    return null;
  }

  const parser = new BooleanParser(tokens, field);
  return parser.parse();
}

/**
 * Build a MongoDB query from visual Boolean builder clauses.
 * Each clause has: { operator: 'AND'|'OR'|'NOT', field: ..., term: string }
 */
export interface BooleanClauseSpec {
  operator: 'AND' | 'OR' | 'NOT';
  field: BooleanQueryField;
  term: string;
}

export function buildQueryFromClauses(clauses: BooleanClauseSpec[]): object | null {
  const activeClauses = clauses.filter((c) => c.term.trim());
  if (activeClauses.length === 0) return null;

  // First clause is always an implicit starting AND/match
  let result: object | null = buildTermClause(activeClauses[0].term.trim(), activeClauses[0].field);

  for (let i = 1; i < activeClauses.length; i++) {
    const clause = activeClauses[i];
    const clauseQuery = buildTermClause(clause.term.trim(), clause.field);

    if (clause.operator === 'AND') {
      result = { $and: [result, clauseQuery] };
    } else if (clause.operator === 'OR') {
      result = { $or: [result, clauseQuery] };
    } else if (clause.operator === 'NOT') {
      result = { $and: [result, { $nor: [clauseQuery] }] };
    }
  }

  return result;
}

export type SqlParamAdder = (value: any) => string;

function escapeLike(term: string): string {
  return `%${term.replace(/[\\%_]/g, '\\$&')}%`;
}

function buildSqlTermClause(term: string, field: BooleanQueryField, addParam: SqlParamAdder): string {
  const p = addParam(escapeLike(term));

  switch (field) {
    case 'title':
      return `pm.title ILIKE ${p} ESCAPE '\\'`;
    case 'abstract':
      return `COALESCE(pm.abstract, '') ILIKE ${p} ESCAPE '\\'`;
    case 'inventor':
      return `EXISTS (SELECT 1 FROM patent_inventor pi JOIN inventor i ON i.id = pi.inventor_id WHERE pi.patent_id = pm.id AND i.name ILIKE ${p} ESCAPE '\\')`;
    case 'applicant':
      return `EXISTS (SELECT 1 FROM patent_applicant pa JOIN applicant a ON a.id = pa.applicant_id WHERE pa.patent_id = pm.id AND a.name ILIKE ${p} ESCAPE '\\')`;
    case 'ipc':
      return `EXISTS (SELECT 1 FROM patent_classification pc JOIN classification c ON c.id = pc.classification_id WHERE pc.patent_id = pm.id AND c.scheme = 'IPCR' AND c.code ILIKE ${p} ESCAPE '\\')`;
    case 'all':
    default:
      return `(pm.title ILIKE ${p} ESCAPE '\\' OR COALESCE(pm.abstract, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(pd.display_key, '') ILIKE ${p} ESCAPE '\\' OR EXISTS (SELECT 1 FROM patent_applicant pa JOIN applicant a ON a.id = pa.applicant_id WHERE pa.patent_id = pm.id AND a.name ILIKE ${p} ESCAPE '\\') OR EXISTS (SELECT 1 FROM patent_inventor pi JOIN inventor i ON i.id = pi.inventor_id WHERE pi.patent_id = pm.id AND i.name ILIKE ${p} ESCAPE '\\'))`;
  }
}

class BooleanSqlParser {
  private tokens: Token[];
  private pos = 0;
  private field: BooleanQueryField;
  private addParam: SqlParamAdder;

  constructor(tokens: Token[], field: BooleanQueryField, addParam: SqlParamAdder) {
    this.tokens = tokens;
    this.field = field;
    this.addParam = addParam;
  }

  private peek(): Token | null {
    return this.pos < this.tokens.length ? this.tokens[this.pos] : null;
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parse(): string | null {
    if (this.tokens.length === 0) return null;
    return this.parseOr();
  }

  private parseOr(): string | null {
    let left = this.parseAnd();
    while (this.peek()?.type === 'OR') {
      this.consume();
      const right = this.parseAnd();
      if (left && right) left = `(${left} OR ${right})`;
      else left = left || right;
    }
    return left;
  }

  private parseAnd(): string | null {
    let left = this.parseNot();
    while (this.peek()?.type === 'AND') {
      this.consume();
      const right = this.parseNot();
      if (left && right) left = `(${left} AND ${right})`;
      else left = left || right;
    }
    while (
      this.peek() !== null &&
      this.peek()?.type !== 'OR' &&
      this.peek()?.type !== 'AND' &&
      this.peek()?.type !== 'RPAREN'
    ) {
      const right = this.parseNot();
      if (left && right) left = `(${left} AND ${right})`;
      else left = left || right;
    }
    return left;
  }

  private parseNot(): string | null {
    if (this.peek()?.type === 'NOT') {
      this.consume();
      const operand = this.parsePrimary();
      return operand ? `NOT (${operand})` : null;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): string | null {
    const tok = this.peek();
    if (!tok) return null;
    if (tok.type === 'LPAREN') {
      this.consume();
      const inner = this.parseOr();
      if (this.peek()?.type === 'RPAREN') this.consume();
      return inner ? `(${inner})` : null;
    }
    if (tok.type === 'TERM') {
      this.consume();
      return buildSqlTermClause(tok.value, this.field, this.addParam);
    }
    this.consume();
    return null;
  }
}

export function parseBooleanQuerySql(
  input: string,
  field: BooleanQueryField,
  addParam: SqlParamAdder
): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const tokens = tokenize(trimmed);
  if (tokens.length === 0) return null;
  const hasBooleanOp = tokens.some(
    (t) => t.type === 'AND' || t.type === 'OR' || t.type === 'NOT' || t.type === 'LPAREN'
  );
  if (!hasBooleanOp) return null;
  return new BooleanSqlParser(tokens, field, addParam).parse();
}

export function buildSqlFromClauses(
  clauses: BooleanClauseSpec[],
  addParam: SqlParamAdder
): string | null {
  const activeClauses = clauses.filter((c) => c.term.trim());
  if (activeClauses.length === 0) return null;

  let result = buildSqlTermClause(activeClauses[0].term.trim(), activeClauses[0].field, addParam);
  for (let i = 1; i < activeClauses.length; i++) {
    const clause = activeClauses[i];
    const clauseSql = buildSqlTermClause(clause.term.trim(), clause.field, addParam);
    if (clause.operator === 'AND') {
      result = `(${result} AND ${clauseSql})`;
    } else if (clause.operator === 'OR') {
      result = `(${result} OR ${clauseSql})`;
    } else if (clause.operator === 'NOT') {
      result = `(${result} AND NOT (${clauseSql}))`;
    }
  }
  return result;
}
