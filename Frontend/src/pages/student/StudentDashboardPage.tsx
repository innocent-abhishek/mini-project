import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Filter,
  X,
  RotateCcw,
  Sparkles,
  Lightbulb,
  GraduationCap,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Info,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PatentCard, PatentSummary } from '../../components/patent/PatentCard';
import { DidYouMeanBanner } from '../../components/search/DidYouMeanBanner';
import { useSpellCheck } from '../../hooks/useSpellCheck';
import { apiClient } from '../../lib/apiClient';

type SearchField = 'all' | 'title' | 'abstract' | 'inventor' | 'applicant';

interface FilterOptions {
  jurisdictions: string[];
  years: number[];
  legalStatuses: string[];
}

const SEARCH_EXAMPLES = [
  { label: 'solar energy', query: 'solar energy', isBoolean: false },
  { label: 'electric vehicle', query: 'electric vehicle', isBoolean: false },
  { label: 'battery technology', query: 'battery technology', isBoolean: false },
  { label: 'solar AND battery', query: 'solar AND battery', isBoolean: true },
  { label: 'AI OR machine learning', query: 'AI OR machine learning', isBoolean: true },
  { label: 'drone NOT military', query: 'drone NOT military', isBoolean: true },
];

export const StudentDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Search & Filter State
  const [searchEngine] = useState<'optimal' | 'normal'>('optimal');
  const [searchMetrics, setSearchMetrics] = useState<any>(null);
  const [searchExecutionTimeMs, setSearchExecutionTimeMs] = useState<number | null>(null);
  const [keyword, setKeyword] = useState<string>('');
  const [searchField, setSearchField] = useState<SearchField>('all');
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedIpc, setSelectedIpc] = useState<string>('');

  // Results & Pagination State
  const [patents, setPatents] = useState<PatentSummary[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(12);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Dynamic Filter Options
  const [filterOptions, setFilterOptions] = useState<FilterOptions>({
    jurisdictions: [],
    years: [],
    legalStatuses: [],
  });

  // Load filter options on mount
  useEffect(() => {
    const fetchFilters = async () => {
      try {
        const res = await apiClient.get('/patents/filter-options');
        if (res.data?.success) {
          setFilterOptions({
            jurisdictions: res.data.data.jurisdictions || [],
            years: res.data.data.years || [],
            legalStatuses: res.data.data.legalStatuses || [],
          });
        }
      } catch (err) {
        console.error('Failed to load filter options:', err);
      }
    };
    fetchFilters();
  }, []);

  // Spelling Detection Hook (disabled for structured name fields)
  const spellCheckEnabled = searchField !== 'inventor' && searchField !== 'applicant';
  const {
    suggestion,
    dismissSuggestion,
    acceptSuggestion,
  } = useSpellCheck(keyword, { enabled: spellCheckEnabled });

  // Fetch Patents using common API
  const fetchPatents = useCallback(async (overrideKeyword?: string) => {
    try {
      setIsLoading(true);
      setSearchExecutionTimeMs(null);
      const activeKeyword = overrideKeyword !== undefined ? overrideKeyword : keyword;
      const params: Record<string, any> = {
        page,
        limit,
        sort: 'relevance',
      };

      // Search keyword mapped to appropriate field or general 'q'
      if (activeKeyword.trim()) {
        if (searchField === 'all') {
          params.q = activeKeyword.trim();
        } else if (searchField === 'title') {
          params.title = activeKeyword.trim();
        } else if (searchField === 'abstract') {
          params.abstract = activeKeyword.trim();
        } else if (searchField === 'inventor') {
          params.inventor = activeKeyword.trim();
        } else if (searchField === 'applicant') {
          params.applicant = activeKeyword.trim();
        }
      }

      // Simple filters
      if (selectedJurisdiction) params.jurisdiction = selectedJurisdiction;
      if (selectedYear) params.publicationYear = selectedYear;
      if (selectedStatus) params.legalStatus = selectedStatus;
      if (selectedIpc.trim()) params.ipcr = selectedIpc.trim();

      const endpoint = searchEngine === 'optimal' ? '/patents/optimal' : '/patents';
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
      console.error('Failed to search patents:', err);
      toast.error(err?.response?.data?.message || 'Failed to search patents.');
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, keyword, searchField, selectedJurisdiction, selectedYear, selectedStatus, selectedIpc, searchEngine]);

  useEffect(() => {
    fetchPatents();
  }, [fetchPatents]);

  const handleAcceptSuggestion = (suggested: string) => {
    acceptSuggestion();
    setKeyword(suggested);
    setPage(1);
    fetchPatents(suggested);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchPatents();
  };

  const handleExampleClick = (example: typeof SEARCH_EXAMPLES[0]) => {
    setKeyword(example.query);
    setSearchField('all');
    setPage(1);
  };

  const handleResetFilters = () => {
    setKeyword('');
    setSearchField('all');
    setSelectedJurisdiction('');
    setSelectedYear('');
    setSelectedStatus('');
    setSelectedIpc('');
    setPage(1);
  };

  const handleSelectPatent = (id: string) => {
    navigate(`/patents/${id}`, {
      state: {
        from: location.pathname,
        keyword,
        page,
        jurisdiction: selectedJurisdiction,
      },
    });
  };

  const hasActiveFilters = Boolean(
    keyword || selectedJurisdiction || selectedYear || selectedStatus || selectedIpc || searchField !== 'all'
  );

  return (
    <DashboardLayout activeRole="STUDENT">
      <div className="space-y-8 animate-fade-in">
        {/* Welcome & Header Section */}
        <div className="bg-gradient-to-br from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden border border-blue-800/40">
          <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-radial from-blue-500/10 to-transparent pointer-events-none" />
          
          <div className="max-w-3xl space-y-3 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold backdrop-blur-md">
              <GraduationCap size={14} />
              <span>Student Research Edition</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Discover Patents
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              Explore existing inventions and discover ideas for your academic assignments, mini projects, and final-year innovations.
            </p>

            {user && (
              <p className="text-xs text-blue-200/80 pt-1">
                Welcome back, <strong className="text-white">{user.firstName}</strong>! Start by typing keywords below or exploring suggested topics.
              </p>
            )}
          </div>
        </div>

        {/* Search Bar & Target Field Selector */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
          <form onSubmit={handleSearchSubmit} className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch gap-3">
              {/* Field Scope Dropdown */}
              <div className="sm:w-48 shrink-0">
                <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Search In
                </label>
                <select
                  value={searchField}
                  onChange={(e) => setSearchField(e.target.value as SearchField)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="all">All Fields</option>
                  <option value="title">Patent Title</option>
                  <option value="abstract">Abstract</option>
                  <option value="inventor">Inventor Name</option>
                  <option value="applicant">Applicant / University</option>
                </select>
              </div>

              {/* Main Search Input */}
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Keywords
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Search inventions (e.g. electric vehicle, solar AND battery, AI OR neural network, drone NOT military)..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs sm:text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
                  />
                </div>
                {/* Spelling correction suggestion directly below keyword input */}
                <DidYouMeanBanner
                  suggestion={suggestion}
                  onAccept={handleAcceptSuggestion}
                  onReject={dismissSuggestion}
                  accentColor="blue"
                  className="mt-2"
                />
              </div>

              {/* Submit Button */}
              <div className="sm:self-end">
                <button
                  type="submit"
                  className="w-full sm:w-auto px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center justify-center gap-2"
                >
                  <Search size={15} />
                  <span>Search</span>
                </button>
              </div>
            </div>

            {/* Quick Search Examples */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-[var(--color-text-secondary)]">
              <span className="font-semibold flex items-center gap-1 shrink-0">
                <Lightbulb size={13} className="text-amber-500" />
                Examples:
              </span>
              {SEARCH_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => handleExampleClick(ex)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition-colors border ${
                    keyword === ex.query
                      ? 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-700 font-semibold'
                      : 'bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-[var(--color-text-primary)] border-[var(--color-border)]'
                  }`}
                >
                  {ex.label}
                  {ex.isBoolean && (
                    <span className="ml-1 text-[9px] uppercase px-1 py-0.5 rounded bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold">
                      Boolean
                    </span>
                  )}
                </button>
              ))}
            </div>
          </form>

          {/* Simple Filters Section */}
          <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-text-primary)]">
                <SlidersHorizontal size={14} className="text-blue-600" />
                <span>Simple Filters</span>
              </div>

              {hasActiveFilters && (
                <button
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
                >
                  <RotateCcw size={12} />
                  <span>Reset All</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {/* Jurisdiction */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  Jurisdiction
                </label>
                <select
                  value={selectedJurisdiction}
                  onChange={(e) => {
                    setSelectedJurisdiction(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Jurisdictions</option>
                  {filterOptions.jurisdictions.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
              </div>

              {/* Publication Year */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  Publication Year
                </label>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Any Year</option>
                  {filterOptions.years.slice(0, 30).map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              {/* Legal Status */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  Legal Status
                </label>
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setPage(1);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">All Statuses</option>
                  {filterOptions.legalStatuses.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              {/* IPC Classification */}
              <div>
                <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                  IPC Classification
                </label>
                <input
                  type="text"
                  value={selectedIpc}
                  onChange={(e) => {
                    setSelectedIpc(e.target.value);
                    setPage(1);
                  }}
                  placeholder="e.g. H01L, G06F"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] placeholder-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Search Tips Explanatory Card */}
        <div className="bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/40 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
          <BookOpen size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs">
            <h4 className="font-bold text-blue-900 dark:text-blue-200">
              Search Tips for Academic &amp; Project Research
            </h4>
            <p className="text-blue-800/80 dark:text-blue-300/80 leading-relaxed">
              Patents use formal technical vocabulary. If searching for a project concept like <em>"wireless phone charger"</em>, also try searching for <em>"inductive power transfer"</em> or <em>"electromagnetic resonance"</em>. Use the <strong>Search In</strong> selector to focus your search on Titles or Abstracts. You can also use <strong>AND</strong>, <strong>OR</strong>, and <strong>NOT</strong> operators directly in the search box — for example: <code>solar AND battery</code>, <code>AI OR neural network</code>, or <code>drone NOT military</code>.
            </p>
          </div>
        </div>

        {/* Results Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[var(--color-border)]">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-bold text-[var(--color-text-primary)] tracking-tight">
                Patent Search Results
              </h2>
              {!isLoading && searchExecutionTimeMs !== null && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                  title="Backend Search Execution Time (measured on server)"
                >
                  <Clock size={11} className="text-emerald-600 dark:text-emerald-400" />
                  <span>Search Response Time: <strong>{searchExecutionTimeMs} ms</strong></span>
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
              Showing {patents.length} of {total.toLocaleString()} patent documents from the source database.
            </p>
          </div>

          {totalPages > 1 && (
            <div className="text-xs font-medium text-[var(--color-text-secondary)]">
              Page <strong>{page}</strong> of <strong>{totalPages}</strong>
            </div>
          )}
        </div>

        {/* Results Grid / Loading / Empty */}
        {isLoading ? (
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-16 text-center space-y-3">
            <div className="inline-block animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full" />
            <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
              Retrieving patent publications from database...
            </p>
          </div>
        ) : patents.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-12 text-center space-y-3">
            <div className="w-12 h-12 bg-gray-100 dark:bg-slate-800 text-[var(--color-text-secondary)] rounded-2xl flex items-center justify-center mx-auto">
              <Search size={22} />
            </div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              No matching patents found
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] max-w-md mx-auto">
              Try adjusting your keywords, selecting "All Fields", or clearing filters to broaden your search.
            </p>
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {patents.map((patent) => (
              <PatentCard
                key={patent._id}
                patent={patent}
                onSelect={handleSelectPatent}
              />
            ))}
          </div>
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border)]">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft size={14} />
              <span>Previous</span>
            </button>

            <span className="text-xs text-[var(--color-text-secondary)] font-medium">
              Page {page} of {totalPages}
            </span>

            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
            >
              <span>Next</span>
              <ChevronRight size={14} />
            </button>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default StudentDashboardPage;
