/**
 * BooleanQueryBuilder — shared functional component for Researcher and Attorney dashboards.
 *
 * Renders a visual clause editor where users add/remove rows, each with:
 *   - operator (AND | OR | NOT) — except the first row which starts with "WHERE"
 *   - field (title | abstract | applicant | inventor | ipc | all)
 *   - search term input
 *
 * When "Execute Boolean Search" is clicked, it serialises the clauses as JSON
 * and passes them to the parent via onSearch(clauses).
 *
 * Props:
 *   onSearch(clauses): void — called with the clause array when user clicks Execute
 *   onClear(): void         — called when user clicks Clear All
 *   accentColor: 'blue' | 'indigo'  — theme colour matching the dashboard
 */

import React, { useState } from 'react';
import { Plus, Trash2, Play, RotateCcw } from 'lucide-react';
import { DidYouMeanBanner } from './DidYouMeanBanner';
import { useSpellCheck } from '../../hooks/useSpellCheck';

export type BooleanOperator = 'AND' | 'OR' | 'NOT';
export type BooleanField = 'all' | 'title' | 'abstract' | 'applicant' | 'inventor' | 'ipc';

export interface BooleanClause {
  id: string;
  operator: BooleanOperator;
  field: BooleanField;
  term: string;
}

interface Props {
  onSearch: (clauses: BooleanClause[]) => void;
  onClear: () => void;
  accentColor?: 'blue' | 'indigo';
  initialClauses?: BooleanClause[];
}

const FIELD_LABELS: Record<BooleanField, string> = {
  all:      'Any Field',
  title:    'Title',
  abstract: 'Abstract',
  applicant:'Applicant',
  inventor: 'Inventor',
  ipc:      'IPC Code',
};

const DEFAULT_CLAUSES: BooleanClause[] = [
  { id: '1', operator: 'AND', field: 'title',    term: '' },
  { id: '2', operator: 'AND', field: 'abstract', term: '' },
];

interface ClauseRowProps {
  clause: BooleanClause;
  idx: number;
  totalCount: number;
  accent: 'blue' | 'indigo';
  operatorClasses: Record<BooleanOperator, string>;
  updateClause: (id: string, patch: Partial<BooleanClause>) => void;
  removeClause: (id: string) => void;
}

const BooleanClauseRow: React.FC<ClauseRowProps> = ({
  clause,
  idx,
  totalCount,
  accent,
  operatorClasses,
  updateClause,
  removeClause,
}) => {
  // Only spell-check free-text fields (all, title, abstract); do NOT spell-check names or IPC codes
  const isSpellCheckField =
    clause.field === 'all' || clause.field === 'title' || clause.field === 'abstract';

  const {
    suggestion,
    dismissSuggestion,
    acceptSuggestion,
  } = useSpellCheck(clause.term, { enabled: isSpellCheckField });

  return (
    <div className="flex flex-col gap-1.5 bg-[var(--color-surface)] p-2.5 rounded-xl border border-[var(--color-border)] shadow-xs">
      <div className="flex flex-wrap items-center gap-2">
        {/* Operator / WHERE label */}
        {idx === 0 ? (
          <span className="px-2.5 py-1.5 text-xs font-bold text-[var(--color-text-secondary)] shrink-0 w-14 text-center">
            WHERE
          </span>
        ) : (
          <select
            value={clause.operator}
            onChange={(e) => updateClause(clause.id, { operator: e.target.value as BooleanOperator })}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold shrink-0 w-16 ${operatorClasses[clause.operator]}`}
          >
            <option value="AND">AND</option>
            <option value="OR">OR</option>
            <option value="NOT">NOT</option>
          </select>
        )}

        {/* Field selector */}
        <select
          value={clause.field}
          onChange={(e) => updateClause(clause.id, { field: e.target.value as BooleanField })}
          className="px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-primary)] shrink-0"
        >
          {(Object.entries(FIELD_LABELS) as [BooleanField, string][]).map(([val, label]) => (
            <option key={val} value={val}>{label}</option>
          ))}
        </select>

        {/* Term input */}
        <input
          type="text"
          value={clause.term}
          onChange={(e) => updateClause(clause.id, { term: e.target.value })}
          placeholder="Enter search term..."
          className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />

        {/* Remove button */}
        {totalCount > 1 && (
          <button
            type="button"
            onClick={() => removeClause(clause.id)}
            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors shrink-0"
            title="Remove condition"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>

      {/* Suggestion directly below clause term input */}
      <DidYouMeanBanner
        suggestion={suggestion}
        onAccept={(suggested) => {
          acceptSuggestion();
          updateClause(clause.id, { term: suggested });
        }}
        onReject={dismissSuggestion}
        accentColor={accent}
        compact
        className="w-full"
      />
    </div>
  );
};

export const BooleanQueryBuilder: React.FC<Props> = ({
  onSearch,
  onClear,
  accentColor = 'blue',
  initialClauses,
}) => {
  const [clauses, setClauses] = useState<BooleanClause[]>(
    initialClauses ?? DEFAULT_CLAUSES
  );

  const accent = accentColor === 'indigo' ? 'indigo' : 'blue';

  const updateClause = (id: string, patch: Partial<BooleanClause>) => {
    setClauses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const addClause = () => {
    setClauses((prev) => [
      ...prev,
      { id: String(Date.now()), operator: 'AND', field: 'title', term: '' },
    ]);
  };

  const removeClause = (id: string) => {
    setClauses((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const handleExecute = () => {
    const activeClauses = clauses.filter((c) => c.term.trim());
    if (activeClauses.length === 0) return;
    onSearch(activeClauses);
  };

  const handleClear = () => {
    setClauses(DEFAULT_CLAUSES);
    onClear();
  };

  // Build human-readable query string for preview
  const queryPreview = clauses
    .filter((c) => c.term.trim())
    .map((c, i) =>
      i === 0
        ? `${FIELD_LABELS[c.field]}:"${c.term}"`
        : `${c.operator} ${FIELD_LABELS[c.field]}:"${c.term}"`
    )
    .join(' ');

  const operatorClasses = {
    AND: `bg-${accent}-50 dark:bg-${accent}-950/50 text-${accent}-700 dark:text-${accent}-300 border-${accent}-300 dark:border-${accent}-800`,
    OR:  'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
    NOT: 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800',
  };

  return (
    <div className="space-y-3">
      {/* Clauses */}
      <div className="space-y-2">
        {clauses.map((clause, idx) => (
          <BooleanClauseRow
            key={clause.id}
            clause={clause}
            idx={idx}
            totalCount={clauses.length}
            accent={accent}
            operatorClasses={operatorClasses}
            updateClause={updateClause}
            removeClause={removeClause}
          />
        ))}
      </div>

      {/* Query Preview */}
      {queryPreview && (
        <div className="text-[11px] font-mono text-[var(--color-text-secondary)] bg-gray-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg border border-[var(--color-border)] break-all leading-relaxed">
          <span className="text-[var(--color-text-secondary)] font-sans font-semibold mr-1">Query:</span>
          {queryPreview}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={addClause}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-${accent}-300 dark:border-${accent}-800 text-xs font-semibold text-${accent}-700 dark:text-${accent}-300 hover:bg-${accent}-50 transition-colors shadow-xs`}
        >
          <Plus size={13} />
          <span>Add Condition</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-secondary)] hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw size={12} />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={handleExecute}
            disabled={!clauses.some((c) => c.term.trim())}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-${accent}-600 hover:bg-${accent}-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors shadow-sm`}
          >
            <Play size={12} />
            <span>Execute Boolean Search</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default BooleanQueryBuilder;
