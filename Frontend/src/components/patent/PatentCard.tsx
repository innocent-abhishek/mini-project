import React from 'react';
import {
  Calendar,
  Building,
  User,
  Layers,
  ArrowRight,
  ExternalLink,
  Tag,
} from 'lucide-react';

export interface PatentSummary {
  _id: string;
  title: string;
  Title?: string;
  abstract?: string;
  Abstract?: string;
  jurisdiction?: string;
  publicationNumber?: string;
  publicationDate?: string;
  publicationYear?: number;
  kindCode?: string;
  displayKey?: string;
  legalStatus?: string;
  applicants?: string[];
  inventors?: string[];
  fullTextAvailable?: boolean;
  originalPatentUrl?: string;
}

interface PatentCardProps {
  patent: PatentSummary;
  onSelect: (id: string) => void;
  highlightTerm?: string;
  roleBadgeText?: string;
}

export const getStatusBadgeColor = (status?: string): string => {
  switch (status?.toUpperCase()) {
    case 'ACTIVE':
      return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'PENDING':
      return 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'EXPIRED':
      return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700';
    case 'REVOKED':
    case 'LAPSED':
      return 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800';
    default:
      return 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
  }
};

export const PatentCard: React.FC<PatentCardProps> = ({ patent, onSelect }) => {
  const title = patent.title || patent.Title || 'Untitled Patent';
  const rawAbstract = (patent.abstract || patent.Abstract || '').trim();
  const hasAbstract = Boolean(
    rawAbstract &&
    rawAbstract !== '-' &&
    rawAbstract.toLowerCase() !== 'null' &&
    rawAbstract.toLowerCase() !== 'undefined'
  );

  const displayPubNumber = patent.publicationNumber || patent.displayKey || 'N/A';
  const applicants = Array.isArray(patent.applicants) ? patent.applicants : [];
  const inventors = Array.isArray(patent.inventors) ? patent.inventors : [];

  return (
    <div
      onClick={() => onSelect(patent._id)}
      className="group relative bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-blue-500/60 dark:hover:border-blue-400/50 rounded-2xl p-5 sm:p-6 transition-all duration-200 hover:shadow-lg hover:shadow-blue-500/5 cursor-pointer flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        {/* Top Badges Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {patent.jurisdiction && (
              <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono">
                {patent.jurisdiction}
              </span>
            )}
            <span className="text-xs font-mono font-semibold text-[var(--color-text-secondary)]">
              {displayPubNumber}
            </span>
            {patent.kindCode && (
              <span className="text-[11px] font-mono text-[var(--color-text-secondary)]">
                ({patent.kindCode})
              </span>
            )}
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getStatusBadgeColor(
                patent.legalStatus
              )}`}
            >
              {patent.legalStatus || 'ACTIVE'}
            </span>
          </div>

          {patent.fullTextAvailable && (
            <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
              <Layers size={11} />
              Full-Text
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)] group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2 leading-snug">
          {title}
        </h3>

        {/* Abstract Preview */}
        {hasAbstract ? (
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] line-clamp-3 leading-relaxed">
            {rawAbstract}
          </p>
        ) : (
          <p className="text-xs italic text-[var(--color-text-secondary)] opacity-70">
            Abstract not available in the source dataset.
          </p>
        )}
      </div>

      {/* Footer Meta Grid */}
      <div className="pt-3 border-t border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[var(--color-text-secondary)]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {/* Publication Date */}
          {patent.publicationDate && (
            <div className="flex items-center gap-1.5">
              <Calendar size={13} className="text-blue-600 dark:text-blue-400 shrink-0" />
              <span>Published: {patent.publicationDate}</span>
            </div>
          )}

          {/* Applicant */}
          {applicants.length > 0 && (
            <div className="flex items-center gap-1.5 max-w-[260px] truncate" title={applicants.join(', ')}>
              <Building size={13} className="text-purple-600 dark:text-purple-400 shrink-0" />
              <span className="truncate">{applicants[0]}{applicants.length > 1 ? ` (+${applicants.length - 1})` : ''}</span>
            </div>
          )}

          {/* Inventor */}
          {inventors.length > 0 && (
            <div className="flex items-center gap-1.5 max-w-[220px] truncate" title={inventors.join(', ')}>
              <User size={13} className="text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">{inventors[0]}{inventors.length > 1 ? ` (+${inventors.length - 1})` : ''}</span>
            </div>
          )}
        </div>

        {/* View Details CTA */}
        <div className="flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 group-hover:translate-x-0.5 transition-transform shrink-0">
          <span>View Details</span>
          <ArrowRight size={13} />
        </div>
      </div>
    </div>
  );
};
