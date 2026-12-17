import React from 'react';
import { Zap, Database, Sparkles, Clock, Layers } from 'lucide-react';

export type SearchEngineMode = 'normal' | 'optimal';

interface SearchModeSelectorProps {
  mode: SearchEngineMode;
  onChange: (mode: SearchEngineMode) => void;
  accentColor?: 'blue' | 'indigo' | 'emerald' | 'slate';
  metrics?: {
    totalTimeMs?: number;
    postingLookupTimeMs?: number;
    scoringTimeMs?: number;
    candidatePatentCount?: number;
  } | null;
  className?: string;
}

export const SearchModeSelector: React.FC<SearchModeSelectorProps> = ({
  mode,
  onChange,
  accentColor = 'blue',
  metrics,
  className = '',
}) => {
  const getActiveBadgeClasses = () => {
    switch (accentColor) {
      case 'indigo':
        return 'bg-indigo-600 text-white shadow-xs';
      case 'emerald':
        return 'bg-emerald-600 text-white shadow-xs';
      case 'slate':
        return 'bg-slate-800 text-white shadow-xs';
      case 'blue':
      default:
        return 'bg-blue-600 text-white shadow-xs';
    }
  };

  const getMetricsPillClasses = () => {
    switch (accentColor) {
      case 'indigo':
        return 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900/60';
      case 'emerald':
        return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900/60';
      case 'slate':
        return 'bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
      case 'blue':
      default:
        return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-900/60';
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Toggle Pills */}
        <div className="inline-flex items-center p-1 rounded-xl bg-gray-100 dark:bg-slate-800/80 border border-[var(--color-border)] text-xs font-semibold">
          <button
            type="button"
            onClick={() => onChange('normal')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              mode === 'normal'
                ? getActiveBadgeClasses()
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Database size={13} />
            <span>Normal Search</span>
          </button>

          <button
            type="button"
            onClick={() => onChange('optimal')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
              mode === 'optimal'
                ? getActiveBadgeClasses()
                : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Zap size={13} />
            <span>Optimal Search (TF-IDF Index)</span>
          </button>
        </div>

        {/* Real-time Instrumentation / Metrics Pill */}
        {mode === 'optimal' && metrics && metrics.totalTimeMs !== undefined && (
          <div
            className={`inline-flex items-center gap-3 px-3 py-1 rounded-xl border text-[11px] font-mono ${getMetricsPillClasses()} animate-fade-in`}
          >
            <span className="flex items-center gap-1">
              <Clock size={12} />
              <strong>{metrics.totalTimeMs}ms</strong>
            </span>
            {metrics.candidatePatentCount !== undefined && (
              <span className="flex items-center gap-1">
                <Layers size={12} />
                <span>{metrics.candidatePatentCount} candidates</span>
              </span>
            )}
            {metrics.scoringTimeMs !== undefined && metrics.scoringTimeMs > 0 && (
              <span>scoring: {metrics.scoringTimeMs}ms</span>
            )}
          </div>
        )}
      </div>

      <div className="text-[11px] text-[var(--color-text-secondary)]">
        {mode === 'optimal' ? (
          <p>
            Using <strong>Persistent Inverted Index</strong> with two-pointer Boolean operations and <strong>TF-IDF relevance ranking</strong> with field weighting.
          </p>
        ) : (
          <p>
            Using standard database query execution with multi-field regex matching.
          </p>
        )}
      </div>
    </div>
  );
};
