import React from 'react';
import { Sparkles, Check, X } from 'lucide-react';

interface DidYouMeanBannerProps {
  suggestion: string | null;
  onAccept: (suggestion: string) => void;
  onReject: () => void;
  className?: string;
  accentColor?: 'blue' | 'indigo';
  compact?: boolean;
}

export const DidYouMeanBanner: React.FC<DidYouMeanBannerProps> = ({
  suggestion,
  onAccept,
  onReject,
  className = '',
  accentColor = 'blue',
  compact = false,
}) => {
  if (!suggestion) {
    return null;
  }

  const isIndigo = accentColor === 'indigo';
  const acceptBtnBg = isIndigo
    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
    : 'bg-blue-600 hover:bg-blue-700 text-white';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/95 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs shadow-xs transition-all animate-fade-in ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Sparkles size={compact ? 13 : 15} className="text-amber-600 dark:text-amber-400 shrink-0" />
        <span className="truncate">
          <strong className="font-semibold text-amber-950 dark:text-amber-100">Did you mean:</strong>{' '}
          <button
            type="button"
            onClick={() => onAccept(suggestion)}
            className="font-bold underline decoration-amber-500 hover:text-blue-600 dark:hover:text-blue-400 focus:outline-none transition-colors"
            title={`Click to search for "${suggestion}"`}
          >
            {suggestion}
          </button>
          ?
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onAccept(suggestion)}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold shadow-xs transition-all ${acceptBtnBg}`}
        >
          <Check size={12} />
          <span>Yes, search this</span>
        </button>

        <button
          type="button"
          onClick={onReject}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-300 border border-gray-300 dark:border-slate-600 transition-colors"
        >
          <X size={12} />
          <span>No, keep my search</span>
        </button>
      </div>
    </div>
  );
};
