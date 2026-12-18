import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Filter,
  X,
  RotateCcw,
  FlaskConical,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Layers,
  FileCode,
  Tag,
  Network,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PatentCard, PatentSummary } from '../../components/patent/PatentCard';
import { BooleanQueryBuilder, BooleanClause } from '../../components/search/BooleanQueryBuilder';
import { DidYouMeanBanner } from '../../components/search/DidYouMeanBanner';
import { useSpellCheck } from '../../hooks/useSpellCheck';
import { apiClient } from '../../lib/apiClient';

interface FilterOptions {
  jurisdictions: string[];
  years: number[];
  legalStatuses: string[];
}

export const ResearcherDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Search Engine Mode
  const [searchEngine] = useState<'optimal' | 'normal'>('optimal');
  const [searchMetrics, setSearchMetrics] = useState<any>(null);
  const [searchExecutionTimeMs, setSearchExecutionTimeMs] = useState<number | null>(null);

  // Primary Keyword Search
  const [keyword, setKeyword] = useState<string>('');

  // Research-Oriented Search Fields
  const [fieldTitle, setFieldTitle] = useState<string>('');
  const [fieldAbstract, setFieldAbstract] = useState<string>('');
  const [fieldInventor, setFieldInventor] = useState<string>('');
  const [fieldAssignee, setFieldAssignee] = useState<string>('');
  const [fieldIpc, setFieldIpc] = useState<string>('');

  // Advanced Filters
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [pubFromDate, setPubFromDate] = useState<string>('');
  const [pubToDate, setPubToDate] = useState<string>('');
  const [appFromDate, setAppFromDate] = useState<string>('');
  const [appToDate, setAppToDate] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [fullTextFilter, setFullTextFilter] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('relevance');

  // Visual Boolean Builder State
  const [showQueryBuilder, setShowQueryBuilder] = useState<boolean>(false);
  // Active Boolean clauses from the builder (null = not in boolean mode)
  const [activeBooleanClauses, setActiveBooleanClauses] = useState<BooleanClause[] | null>(null);

  // Results & Pagination
  const [patents, setPatents] = useState<PatentSummary[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(12);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filter Options from Database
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

  // Spelling Detection Hooks for Free-Text Search Fields
  const {
    suggestion: keywordSuggestion,
    dismissSuggestion: dismissKeywordSuggestion,
    acceptSuggestion: acceptKeywordSuggestion,
  } = useSpellCheck(keyword);

  const {
    suggestion: titleSuggestion,
    dismissSuggestion: dismissTitleSuggestion,
    acceptSuggestion: acceptTitleSuggestion,
  } = useSpellCheck(fieldTitle);

  const {
    suggestion: abstractSuggestion,
    dismissSuggestion: dismissAbstractSuggestion,
    acceptSuggestion: acceptAbstractSuggestion,
  } = useSpellCheck(fieldAbstract);

  // Fetch Patents using common API
  const fetchPatents = useCallback(async (overrides?: {
    keyword?: string;
    fieldTitle?: string;
    fieldAbstract?: string;
  }) => {
    try {
      setIsLoading(true);
      setSearchExecutionTimeMs(null);
      const params: Record<string, any> = {
        page,
        limit,
        sort: sortBy,
      };

      const activeKeyword = overrides?.keyword !== undefined ? overrides.keyword : keyword;
      const activeTitle = overrides?.fieldTitle !== undefined ? overrides.fieldTitle : fieldTitle;
      const activeAbstract = overrides?.fieldAbstract !== undefined ? overrides.fieldAbstract : fieldAbstract;

      if (activeBooleanClauses !== null) {
        // Boolean builder mode: send structured clauses as JSON
        const activeClauses = activeBooleanClauses.filter((c) => c.term.trim());
        if (activeClauses.length > 0) {
          params.booleanClauses = JSON.stringify(
            activeClauses.map((c) => ({ operator: c.operator, field: c.field, term: c.term }))
          );
        }
      } else {
        // Normal keyword + field search
        if (activeKeyword.trim()) params.q = activeKeyword.trim();
        if (activeTitle.trim()) params.title = activeTitle.trim();
        if (activeAbstract.trim()) params.abstract = activeAbstract.trim();
        if (fieldInventor.trim()) params.inventor = fieldInventor.trim();
        if (fieldAssignee.trim()) params.assignee = fieldAssignee.trim();
        if (fieldIpc.trim()) params.ipcr = fieldIpc.trim();
      }

      // These filters apply regardless of mode
      if (selectedJurisdiction) params.jurisdiction = selectedJurisdiction;
      if (selectedYear) params.publicationYear = selectedYear;
      if (pubFromDate) params.fromDate = pubFromDate;
      if (pubToDate) params.toDate = pubToDate;
      if (appFromDate) params.applicationFromDate = appFromDate;
      if (appToDate) params.applicationToDate = appToDate;
      if (selectedStatus) params.legalStatus = selectedStatus;
      if (fullTextFilter) params.fullText = fullTextFilter;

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
  }, [
    page,
    limit,
    sortBy,
    keyword,
    fieldTitle,
    fieldAbstract,
    fieldInventor,
    fieldAssignee,
    fieldIpc,
    selectedJurisdiction,
    selectedYear,
    pubFromDate,
    pubToDate,
    appFromDate,
    appToDate,
    selectedStatus,
    fullTextFilter,
    activeBooleanClauses,
    searchEngine,
  ]);

  useEffect(() => {
    fetchPatents();
  }, [fetchPatents]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveBooleanClauses(null); // Switch back to normal mode on regular submit
    setPage(1);
    fetchPatents();
  };

  const handleResetFilters = () => {
    setKeyword('');
    setFieldTitle('');
    setFieldAbstract('');
    setFieldInventor('');
    setFieldAssignee('');
    setFieldIpc('');
    setSelectedJurisdiction('');
    setSelectedYear('');
    setPubFromDate('');
    setPubToDate('');
    setAppFromDate('');
    setAppToDate('');
    setSelectedStatus('');
    setFullTextFilter('');
    setSortBy('relevance');
    setActiveBooleanClauses(null);
    setPage(1);
  };

  const handleAcceptKeyword = (suggested: string) => {
    acceptKeywordSuggestion();
    setKeyword(suggested);
    setPage(1);
    fetchPatents({ keyword: suggested });
  };

  const handleAcceptTitle = (suggested: string) => {
    acceptTitleSuggestion();
    setFieldTitle(suggested);
    setPage(1);
    fetchPatents({ fieldTitle: suggested });
  };

  const handleAcceptAbstract = (suggested: string) => {
    acceptAbstractSuggestion();
    setFieldAbstract(suggested);
    setPage(1);
    fetchPatents({ fieldAbstract: suggested });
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

  // Boolean builder callbacks
  const handleBooleanSearch = (clauses: BooleanClause[]) => {
    setActiveBooleanClauses(clauses);
    setPage(1);
  };

  const handleBooleanClear = () => {
    setActiveBooleanClauses(null);
  };

  const hasActiveFilters = Boolean(
    keyword ||
      fieldTitle ||
      fieldAbstract ||
      fieldInventor ||
      fieldAssignee ||
      fieldIpc ||
      selectedJurisdiction ||
      selectedYear ||
      pubFromDate ||
      pubToDate ||
      appFromDate ||
      appToDate ||
      selectedStatus ||
      fullTextFilter ||
      activeBooleanClauses !== null
  );

  return (
    <DashboardLayout activeRole="RESEARCHER">
      <div className="space-y-8 animate-fade-in">
        {/* Header Banner */}
        <div className="bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-blue-900/50 relative overflow-hidden">
          <div className="max-w-3xl space-y-3 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold backdrop-blur-md">
              <FlaskConical size={14} />
              <span>Scientific &amp; Technical Research Portal</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Advanced Patent Search
            </h1>
            <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed">
              Explore patent literature using detailed search fields, Boolean expressions, multi-attribute classification codes, and research-oriented bibliographic filters.
            </p>
          </div>
        </div>

        {/* Search & Query Formulation Panel */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6 shadow-sm space-y-6">
          <form onSubmit={handleSearchSubmit} className="space-y-6">
            {/* Primary Keyword Search Bar */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                General Keyword Search
              </label>
              <div className="flex flex-col sm:flex-row items-stretch gap-3">
                <div className="relative flex-1">
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Search across title, abstract, claims and inventors — supports AND, OR, NOT (e.g. CRISPR AND endonuclease NOT viral)..."
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs sm:text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-blue-500/30 font-medium"
                  />
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
                  />
                </div>

                <button
                  type="submit"
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 shrink-0"
                >
                  <Search size={15} />
                  <span>Execute Search</span>
                </button>
              </div>

              {/* Spelling suggestion for General Keyword Search */}
              <DidYouMeanBanner
                suggestion={keywordSuggestion}
                onAccept={handleAcceptKeyword}
                onReject={dismissKeywordSuggestion}
                accentColor="blue"
              />
            </div>

            {/* Research-Oriented Specific Search Fields */}
            <div className="space-y-3 pt-4 border-t border-[var(--color-border)]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)] flex items-center gap-2">
                  <SlidersHorizontal size={14} className="text-blue-600" />
                  <span>Targeted Research Fields</span>
                </h3>
                <span className="text-[11px] text-[var(--color-text-secondary)]">
                  Applies field-specific text filtering (supports AND/OR/NOT per field)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {/* Title */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Title Contains
                  </label>
                  <input
                    type="text"
                    value={fieldTitle}
                    onChange={(e) => setFieldTitle(e.target.value)}
                    placeholder="e.g. semiconductor AND photovoltaic"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <DidYouMeanBanner
                    suggestion={titleSuggestion}
                    onAccept={handleAcceptTitle}
                    onReject={dismissTitleSuggestion}
                    accentColor="blue"
                    compact
                    className="mt-1.5"
                  />
                </div>

                {/* Abstract */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Abstract Contains
                  </label>
                  <input
                    type="text"
                    value={fieldAbstract}
                    onChange={(e) => setFieldAbstract(e.target.value)}
                    placeholder="e.g. graphene OR carbon nanotube"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                  <DidYouMeanBanner
                    suggestion={abstractSuggestion}
                    onAccept={handleAcceptAbstract}
                    onReject={dismissAbstractSuggestion}
                    accentColor="blue"
                    compact
                    className="mt-1.5"
                  />
                </div>

                {/* Inventor */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Inventor Name
                  </label>
                  <input
                    type="text"
                    value={fieldInventor}
                    onChange={(e) => setFieldInventor(e.target.value)}
                    placeholder="e.g. Kumar, Sharma"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Assignee */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Assignee / Institution
                  </label>
                  <input
                    type="text"
                    value={fieldAssignee}
                    onChange={(e) => setFieldAssignee(e.target.value)}
                    placeholder="e.g. ISRO, Samsung, IIT"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* IPC Classification */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    IPC Classification Code
                  </label>
                  <input
                    type="text"
                    value={fieldIpc}
                    onChange={(e) => setFieldIpc(e.target.value)}
                    placeholder="e.g. H01L, C12N, G06F"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Sort Order */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Sort Results By
                  </label>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="relevance">Relevance (Default)</option>
                    <option value="publicationDate_desc">Publication Date (Newest First)</option>
                    <option value="publicationDate_asc">Publication Date (Oldest First)</option>
                    <option value="title_asc">Title (A - Z)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Detailed Filter Panel */}
            <div className="space-y-3 pt-4 border-t border-[var(--color-border)]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)] flex items-center gap-2">
                  <Filter size={14} className="text-blue-600" />
                  <span>Detailed Filter Parameters</span>
                </h3>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
                  >
                    <RotateCcw size={12} />
                    <span>Reset All Fields</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Jurisdiction */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Jurisdiction Code
                  </label>
                  <select
                    value={selectedJurisdiction}
                    onChange={(e) => setSelectedJurisdiction(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">All Jurisdictions</option>
                    {filterOptions.jurisdictions.map((j) => (
                      <option key={j} value={j}>{j}</option>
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
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">All Statuses</option>
                    {filterOptions.legalStatuses.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                {/* Publication Date From */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Publication Date (From)
                  </label>
                  <input
                    type="date"
                    value={pubFromDate}
                    onChange={(e) => setPubFromDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Publication Date To */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Publication Date (To)
                  </label>
                  <input
                    type="date"
                    value={pubToDate}
                    onChange={(e) => setPubToDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Application Date From */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Application Date (From)
                  </label>
                  <input
                    type="date"
                    value={appFromDate}
                    onChange={(e) => setAppFromDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Application Date To */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Application Date (To)
                  </label>
                  <input
                    type="date"
                    value={appToDate}
                    onChange={(e) => setAppToDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>

                {/* Has Full Text */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Full Text Available
                  </label>
                  <select
                    value={fullTextFilter}
                    onChange={(e) => setFullTextFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">All Records</option>
                    <option value="yes">With Full Text</option>
                    <option value="no">Without Full Text</option>
                  </select>
                </div>

                {/* Publication Year */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Publication Year
                  </label>
                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">Any Year</option>
                    {filterOptions.years.slice(0, 30).map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </form>

          {/* Visual Boolean Query Builder */}
          <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Network size={15} className="text-blue-600" />
                <span className="text-xs font-bold text-[var(--color-text-primary)]">
                  Visual Boolean Query Builder
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                  Live
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowQueryBuilder(!showQueryBuilder)}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                {showQueryBuilder ? 'Collapse Builder' : 'Open Query Builder'}
              </button>
            </div>

            {showQueryBuilder && (
              <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/40 bg-blue-50/40 dark:bg-blue-950/20 space-y-4">
                <p className="text-xs text-blue-800 dark:text-blue-200 leading-relaxed">
                  Build a structured Boolean query by adding field-specific conditions with AND, OR, and NOT operators. Click <strong>Execute Boolean Search</strong> to run the query against the patent database.
                </p>
                <BooleanQueryBuilder
                  onSearch={handleBooleanSearch}
                  onClear={handleBooleanClear}
                  accentColor="blue"
                />
                {activeBooleanClauses !== null && (
                  <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-blue-500 inline-block animate-pulse" />
                    Boolean query active — showing {total.toLocaleString()} result{total !== 1 ? 's' : ''}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Results Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-[var(--color-border)]">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-bold text-[var(--color-text-primary)] tracking-tight">
                Research Publication Results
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
              Querying patent literature across selected parameters...
            </p>
          </div>
        ) : patents.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-12 text-center space-y-3">
            <div className="w-12 h-12 bg-gray-100 dark:bg-slate-800 text-[var(--color-text-secondary)] rounded-2xl flex items-center justify-center mx-auto">
              <Search size={22} />
            </div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              No matching patent publications found
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] max-w-md mx-auto">
              No patents matched your combined field parameters. Try broadening your criteria or removing specific constraints.
            </p>
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 transition-colors"
              >
                Clear All Constraints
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

export default ResearcherDashboardPage;
