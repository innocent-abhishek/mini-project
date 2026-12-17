import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Filter,
  X,
  Trash2,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Building,
  User,
  Calendar,
  Layers,
  AlertTriangle,
  RotateCcw,
  UploadCloud,
  FileText,
  SlidersHorizontal,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '../../components/layout/AdminLayout';
import { DidYouMeanBanner } from '../../components/search/DidYouMeanBanner';
import { useSpellCheck } from '../../hooks/useSpellCheck';
import { apiClient } from '../../lib/apiClient';

interface PatentSummary {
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
  legalStatus?: string;
  applicants?: string[];
  inventors?: string[];
  fullTextAvailable?: boolean;
  originalPatentUrl?: string;
  score?: number;
}

interface FilterOptions {
  jurisdictions: string[];
  years: number[];
  legalStatuses: string[];
  documentTypes: string[];
}

const ManagePatentsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Read any preserved state from location (when returning from PatentDetailsPage)
  const savedState = (location.state as any) || {};

  // Search Engine Mode
  const [searchEngine] = useState<'optimal' | 'normal'>('optimal');
  const [searchMetrics, setSearchMetrics] = useState<any>(null);
  const [searchExecutionTimeMs, setSearchExecutionTimeMs] = useState<number | null>(null);

  // Search & Filter State
  const [keyword, setKeyword] = useState<string>(savedState.keyword || '');
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<string>(
    savedState.jurisdiction || ''
  );
  const [selectedStatus, setSelectedStatus] = useState<string>(savedState.legalStatus || '');
  const [selectedYear, setSelectedYear] = useState<string>(
    savedState.publicationYear ? String(savedState.publicationYear) : ''
  );
  const [fullTextFilter, setFullTextFilter] = useState<string>(savedState.fullText || '');
  const [sortBy, setSortBy] = useState<string>(savedState.sort || 'relevance');
  const [page, setPage] = useState<number>(savedState.page || 1);
  const [limit, setLimit] = useState<number>(savedState.limit || 15);

  // Data & State
  const [patents, setPatents] = useState<PatentSummary[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    jurisdictions: [],
    years: [],
    legalStatuses: [],
    documentTypes: [],
  });

  // Mobile filter drawer state
  const [mobileFilterOpen, setMobileFilterOpen] = useState<boolean>(false);

  // Spelling Detection Hook for Admin Keyword Search
  const {
    suggestion,
    dismissSuggestion,
    acceptSuggestion,
  } = useSpellCheck(keyword);

  // Delete modal state
  const [patentToDelete, setPatentToDelete] = useState<PatentSummary | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Fetch dynamic filter options once
  useEffect(() => {
    const fetchFilters = async () => {
      try {
        const res = await apiClient.get('/admin/patents/filter-options');
        if (res.data?.success) {
          setFilterOptions(res.data.data);
        }
      } catch (err) {
        console.error('Failed to load filter options:', err);
      }
    };
    fetchFilters();
  }, []);

  // Fetch patents list
  const fetchPatents = useCallback(async (overrideKeyword?: string) => {
    try {
      setIsLoading(true);
      setSearchExecutionTimeMs(null);
      const params: Record<string, any> = {
        page,
        limit,
        sort: sortBy,
      };

      const activeKeyword = overrideKeyword !== undefined ? overrideKeyword : keyword;
      if (activeKeyword.trim()) params.q = activeKeyword.trim();
      if (selectedJurisdiction) params.jurisdiction = selectedJurisdiction;
      if (selectedStatus) params.legalStatus = selectedStatus;
      if (selectedYear) params.publicationYear = selectedYear;
      if (fullTextFilter === 'true' || fullTextFilter === 'false') {
        params.fullText = fullTextFilter;
      }

      const endpoint = searchEngine === 'optimal' ? '/admin/patents/optimal' : '/admin/patents';
      const res = await apiClient.get(endpoint, { params });
      if (res.data?.success) {
        setPatents(res.data.data.patents);
        setTotal(res.data.data.total);
        setTotalPages(res.data.data.pages || 1);
        setSearchMetrics(res.data.data.metrics || null);
        const timing =
          res.data?.searchExecutionTimeMs ??
          res.data?.data?.searchExecutionTimeMs ??
          res.data?.data?.metrics?.searchExecutionTimeMs ??
          res.data?.data?.metrics?.totalTimeMs ??
          null;
        setSearchExecutionTimeMs(timing);
      }
    } catch (err: any) {
      setSearchExecutionTimeMs(null);
      console.error('Failed to fetch patents:', err);
      toast.error(err?.response?.data?.message || 'Failed to search patents.');
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, sortBy, keyword, selectedJurisdiction, selectedStatus, selectedYear, fullTextFilter, searchEngine]);

  useEffect(() => {
    fetchPatents();
  }, [fetchPatents]);

  // Handle Suggestion Acceptance
  const handleAcceptSuggestion = (suggested: string) => {
    acceptSuggestion();
    setKeyword(suggested);
    setPage(1);
    fetchPatents(suggested);
  };

  // Handle Search Submit
  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchPatents();
  };

  // Reset Filters
  const handleResetFilters = () => {
    setKeyword('');
    setSelectedJurisdiction('');
    setSelectedStatus('');
    setSelectedYear('');
    setFullTextFilter('');
    setSortBy('relevance');
    setPage(1);
  };

  // Delete Confirmation Handler
  const handleDeleteConfirm = async () => {
    if (!patentToDelete) return;
    try {
      setIsDeleting(true);
      const res = await apiClient.delete(`/admin/patents/${patentToDelete._id}`);
      if (res.data?.success) {
        toast.success('Patent deleted successfully.');
        setPatentToDelete(null);
        fetchPatents();
      }
    } catch (err: any) {
      console.error('Failed to delete patent:', err);
      toast.error(err?.response?.data?.message || 'Failed to delete patent record.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Status Badge Color Helper
  const getStatusColor = (status?: string) => {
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

  // State object to pass to details page so returning preserves all filters
  const currentSearchState = {
    keyword,
    jurisdiction: selectedJurisdiction,
    legalStatus: selectedStatus,
    publicationYear: selectedYear,
    fullText: fullTextFilter,
    sort: sortBy,
    page,
    limit,
  };

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in">
        {/* Top Header & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-2 border-b border-[var(--color-border)]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
              Manage Patents
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              Search, filter, view all 31 attributes, and manage patent records.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-xs font-semibold text-[var(--color-text-primary)]"
            >
              <SlidersHorizontal size={14} />
              <span>Filters</span>
            </button>
            <Link
              to="/admin/upload"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-600/20 transition-all"
            >
              <UploadCloud size={14} />
              <span>Upload Patents</span>
            </Link>
          </div>
        </div>



        {/* Search Bar Form */}
        <form onSubmit={handleSearchSubmit} className="relative space-y-2">
          <div className="relative flex items-center">
            <Search
              size={18}
              className="absolute left-4 text-[var(--color-text-secondary)] pointer-events-none"
            />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search patents by title, abstract, applicant or inventor..."
              className="w-full pl-11 pr-24 py-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] placeholder-[var(--color-text-secondary)] shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => {
                  setKeyword('');
                  setPage(1);
                }}
                className="absolute right-20 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] p-1"
              >
                <X size={16} />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-2 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              Search
            </button>
          </div>

          {/* Spelling correction suggestion directly below keyword input */}
          <DidYouMeanBanner
            suggestion={suggestion}
            onAccept={handleAcceptSuggestion}
            onReject={dismissSuggestion}
            accentColor="blue"
          />
        </form>

        {/* Main Content Layout: Left Filter Panel + Right Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Desktop Left Filter Panel */}
          <aside className="hidden lg:block space-y-6">
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5 space-y-5 sticky top-6 shadow-sm">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2">
                  <Filter size={16} className="text-blue-600" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                    Refine Catalog
                  </span>
                </div>
                {(selectedJurisdiction ||
                  selectedStatus ||
                  selectedYear ||
                  fullTextFilter ||
                  keyword) && (
                  <button
                    onClick={handleResetFilters}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                  >
                    <RotateCcw size={11} />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              {/* Jurisdiction Filter */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                  Jurisdiction
                </label>
                <select
                  value={selectedJurisdiction}
                  onChange={(e) => {
                    setSelectedJurisdiction(e.target.value);
                    setPage(1);
                  }}
                  className="input-field text-xs py-2"
                >
                  <option value="">All Jurisdictions</option>
                  {filterOptions.jurisdictions.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </div>

              {/* Legal Status Filter */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                  Legal Status
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setPage(1);
                  }}
                  className="input-field text-xs py-2"
                >
                  <option value="">All Statuses</option>
                  {filterOptions.legalStatuses.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* Publication Year Filter */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                  Publication Year
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setPage(1);
                  }}
                  className="input-field text-xs py-2"
                >
                  <option value="">All Years</option>
                  {filterOptions.years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* Full Text Available */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                  Full-Text Record
                </label>
                <select
                  value={fullTextFilter}
                  onChange={(e) => {
                    setFullTextFilter(e.target.value);
                    setPage(1);
                  }}
                  className="input-field text-xs py-2"
                >
                  <option value="">All Patents</option>
                  <option value="true">Full-Text Available</option>
                  <option value="false">Metadata Only</option>
                </select>
              </div>

              {/* Sort By Filter */}
              <div>
                <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1.5">
                  Sort Order
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value);
                    setPage(1);
                  }}
                  className="input-field text-xs py-2"
                >
                  <option value="relevance">Relevance / Match</option>
                  <option value="publicationDate_desc">Publication Date (Newest first)</option>
                  <option value="publicationDate_asc">Publication Date (Oldest first)</option>
                  <option value="applicationDate_desc">Filing Date (Newest first)</option>
                  <option value="title_asc">Title (A - Z)</option>
                </select>
              </div>
            </div>
          </aside>

          {/* Right Column: Patent List Cards */}
          <section className="lg:col-span-3 space-y-4">
            {/* Results Bar */}
            <div className="flex items-center justify-between text-xs text-[var(--color-text-secondary)] px-1">
              <div>
                {isLoading ? (
                  <span>Searching patent catalog...</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span>
                      Showing <strong className="text-[var(--color-text-primary)]">{patents.length}</strong> of{' '}
                      <strong className="text-[var(--color-text-primary)]">{total.toLocaleString()}</strong> patents
                    </span>
                    {searchExecutionTimeMs !== null && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800" title="Backend Search Execution Time">
                        <Clock size={10} />
                        <span>Search Response Time: <strong>{searchExecutionTimeMs} ms</strong></span>
                      </span>
                    )}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span>Per page:</span>
                <select
                  value={limit}
                  onChange={(e) => {
                    setLimit(Number(e.target.value));
                    setPage(1);
                  }}
                  className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1 text-xs font-medium"
                >
                  <option value={10}>10</option>
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            {/* Loading Indicator */}
            {isLoading && (
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-12 text-center">
                <div className="inline-block animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full mb-3"></div>
                <p className="text-xs text-[var(--color-text-secondary)]">Retrieving patent records...</p>
              </div>
            )}

            {/* Empty State */}
            {!isLoading && patents.length === 0 && (
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-12 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                  <FileText size={28} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                    No Patents Found
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1 max-w-sm mx-auto">
                    {keyword || selectedJurisdiction || selectedStatus || selectedYear
                      ? 'No patents matched your active search and filter criteria. Try adjusting your query or resetting filters.'
                      : 'The patent database is currently empty. Upload individual patents or bulk import via CSV to get started.'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-3 pt-2">
                  {(keyword || selectedJurisdiction || selectedStatus || selectedYear) && (
                    <button
                      onClick={handleResetFilters}
                      className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border)] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      Clear Filters
                    </button>
                  )}
                  <Link
                    to="/admin/upload"
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-600/20"
                  >
                    <UploadCloud size={14} />
                    <span>Upload Patents</span>
                  </Link>
                </div>
              </div>
            )}

            {/* Patent Result Cards */}
            {!isLoading &&
              patents.map((patent) => (
                <div
                  key={patent._id}
                  className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5 hover:border-blue-500/40 hover:shadow-md transition-all space-y-3 group"
                >
                  {/* Top Metadata Badges */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {patent.jurisdiction && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono">
                          {patent.jurisdiction}
                        </span>
                      )}
                      {patent.publicationNumber && (
                        <span className="text-xs font-mono font-semibold text-[var(--color-text-primary)]">
                          {patent.publicationNumber}
                        </span>
                      )}
                      {patent.kindCode && (
                        <span className="text-[11px] font-mono text-[var(--color-text-secondary)]">
                          ({patent.kindCode})
                        </span>
                      )}
                      {patent.publicationDate && (
                        <span className="text-xs text-[var(--color-text-secondary)] flex items-center gap-1">
                          <Calendar size={12} />
                          {patent.publicationDate}
                        </span>
                      )}
                      {patent.fullTextAvailable && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                          <Layers size={10} />
                          Full-Text
                        </span>
                      )}
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getStatusColor(
                        patent.legalStatus
                      )}`}
                    >
                      {patent.legalStatus || 'ACTIVE'}
                    </span>
                  </div>

                  {/* Patent Title */}
                  <h3 className="text-base font-bold text-[var(--color-text-primary)] group-hover:text-blue-600 transition-colors leading-snug">
                    <Link
                      to={`/admin/patents/${patent._id}`}
                      state={currentSearchState}
                      className="hover:underline"
                    >
                      {patent.title || patent.Title}
                    </Link>
                  </h3>

                  {/* Abstract Snippet */}
                  {(patent.abstract || patent.Abstract) && (
                    <p className="text-xs text-[var(--color-text-secondary)] line-clamp-2 leading-relaxed">
                      {patent.abstract || patent.Abstract}
                    </p>
                  )}

                  {/* Applicants & Inventors Bar */}
                  <div className="pt-2 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4 text-[var(--color-text-secondary)]">
                      {patent.applicants && patent.applicants.length > 0 && (
                        <div className="flex items-center gap-1.5 max-w-sm truncate">
                          <Building size={13} className="text-blue-600 shrink-0" />
                          <span className="font-medium text-[var(--color-text-primary)] truncate">
                            {patent.applicants.slice(0, 2).join(', ')}
                            {patent.applicants.length > 2 && ` +${patent.applicants.length - 2} more`}
                          </span>
                        </div>
                      )}

                      {patent.inventors && patent.inventors.length > 0 && (
                        <div className="flex items-center gap-1.5 max-w-sm truncate">
                          <User size={13} className="text-purple-600 shrink-0" />
                          <span className="truncate">
                            {patent.inventors.slice(0, 2).join(', ')}
                            {patent.inventors.length > 2 && ` +${patent.inventors.length - 2} more`}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Actions: View Details, Delete */}
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/admin/patents/${patent._id}`}
                        state={currentSearchState}
                        className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        View Details
                      </Link>

                      <button
                        onClick={() => setPatentToDelete(patent)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                        title="Delete patent record"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}

            {/* Pagination Controls */}
            {!isLoading && totalPages > 1 && (
              <div className="pt-4 flex items-center justify-between border-t border-[var(--color-border)]">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <ChevronLeft size={14} />
                  <span>Previous</span>
                </button>

                <span className="text-xs text-[var(--color-text-secondary)]">
                  Page <strong className="text-[var(--color-text-primary)]">{page}</strong> of{' '}
                  <strong className="text-[var(--color-text-primary)]">{totalPages}</strong>
                </span>

                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <span>Next</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Delete Confirmation Modal */}
        {patentToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 max-w-md w-full shadow-2xl space-y-4">
              <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center">
                <AlertTriangle size={24} />
              </div>

              <div>
                <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                  Confirm Patent Deletion
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1.5 leading-relaxed">
                  Are you sure you want to delete this patent record?
                </p>
                <div className="mt-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-[var(--color-border)] text-xs font-semibold text-[var(--color-text-primary)]">
                  {patentToDelete.title}
                </div>
                <p className="text-[11px] text-red-600 dark:text-red-400 mt-2">
                  This will mark the record as deleted and record an audit log entry.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setPatentToDelete(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border)] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeleteConfirm}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20 transition-all disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Patent'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Filter Drawer */}
        {mobileFilterOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setMobileFilterOpen(false)}
            />
            <div className="relative ml-auto w-80 max-w-full bg-[var(--color-surface)] h-full p-6 shadow-2xl flex flex-col justify-between overflow-y-auto">
              <div className="space-y-5">
                <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)]">
                  <div className="flex items-center gap-2">
                    <Filter size={16} className="text-blue-600" />
                    <span className="text-sm font-bold text-[var(--color-text-primary)]">
                      Filters
                    </span>
                  </div>
                  <button onClick={() => setMobileFilterOpen(false)}>
                    <X size={18} />
                  </button>
                </div>

                {/* Mobile Filters */}
                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                    Jurisdiction
                  </label>
                  <select
                    value={selectedJurisdiction}
                    onChange={(e) => {
                      setSelectedJurisdiction(e.target.value);
                      setPage(1);
                    }}
                    className="input-field text-xs py-2"
                  >
                    <option value="">All Jurisdictions</option>
                    {filterOptions.jurisdictions.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                    Legal Status
                  </label>
                  <select
                    value={selectedStatus}
                    onChange={(e) => {
                      setSelectedStatus(e.target.value);
                      setPage(1);
                    }}
                    className="input-field text-xs py-2"
                  >
                    <option value="">All Statuses</option>
                    {filterOptions.legalStatuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                    Publication Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(e.target.value);
                      setPage(1);
                    }}
                    className="input-field text-xs py-2"
                  >
                    <option value="">All Years</option>
                    {filterOptions.years.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--color-text-primary)] mb-1">
                    Sort Order
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value);
                      setPage(1);
                    }}
                    className="input-field text-xs py-2"
                  >
                    <option value="relevance">Relevance</option>
                    <option value="publicationDate_desc">Newest First</option>
                    <option value="publicationDate_asc">Oldest First</option>
                    <option value="title_asc">Title (A - Z)</option>
                  </select>
                </div>
              </div>

              <div className="pt-6 border-t border-[var(--color-border)] flex items-center justify-between gap-3">
                <button
                  onClick={handleResetFilters}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border)]"
                >
                  Reset
                </button>
                <button
                  onClick={() => setMobileFilterOpen(false)}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-blue-600 text-white"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

export default ManagePatentsPage;
