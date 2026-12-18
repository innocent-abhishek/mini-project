import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  Filter,
  X,
  RotateCcw,
  Scale,
  Hash,
  Shield,
  FileCheck,
  Building,
  Calendar,
  Layers,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  FileText,
  SlidersHorizontal,
  ExternalLink,
  Network,
  Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PatentCard, PatentSummary } from '../../components/patent/PatentCard';
import { apiClient } from '../../lib/apiClient';
import { BooleanQueryBuilder, BooleanClause } from '../../components/search/BooleanQueryBuilder';
import { DidYouMeanBanner } from '../../components/search/DidYouMeanBanner';
import { useSpellCheck } from '../../hooks/useSpellCheck';

interface FilterOptions {
  jurisdictions: string[];
  years: number[];
  legalStatuses: string[];
}

export const AttorneyDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Search Engine Mode
  const [searchEngine] = useState<'optimal' | 'normal'>('optimal');
  const [searchMetrics, setSearchMetrics] = useState<any>(null);
  const [searchExecutionTimeMs, setSearchExecutionTimeMs] = useState<number | null>(null);

  // Search Mode Toggle: Identifier Search vs Full Keyword Search
  const [searchMode, setSearchMode] = useState<'identifiers' | 'keywords'>('identifiers');

  // Patent Identifier Search Inputs
  const [publicationNumber, setPublicationNumber] = useState<string>('');
  const [applicationNumber, setApplicationNumber] = useState<string>('');
  const [priorityNumber, setPriorityNumber] = useState<string>('');

  // General Keyword Search Input
  const [keyword, setKeyword] = useState<string>('');

  // Boolean Query Builder State
  const [activeBooleanClauses, setActiveBooleanClauses] = useState<BooleanClause[] | null>(null);
  const [showQueryBuilder, setShowQueryBuilder] = useState<boolean>(false);

  // Legal & Bibliographic Filters
  const [selectedJurisdiction, setSelectedJurisdiction] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [applicantOwner, setApplicantOwner] = useState<string>('');
  const [pubFromDate, setPubFromDate] = useState<string>('');
  const [pubToDate, setPubToDate] = useState<string>('');
  const [appFromDate, setAppFromDate] = useState<string>('');
  const [appToDate, setAppToDate] = useState<string>('');
  const [ipcCode, setIpcCode] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('relevance');

  // Results & Pagination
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

  // Spelling detection hook for Full-Text Keyword Search (enabled only in keywords mode)
  const {
    suggestion: keywordSuggestion,
    dismissSuggestion: dismissKeywordSuggestion,
    acceptSuggestion: acceptKeywordSuggestion,
  } = useSpellCheck(keyword, { enabled: searchMode === 'keywords' });

  // Fetch Patents using common API
  const fetchPatents = useCallback(async (overrideKeyword?: string) => {
    try {
      setIsLoading(true);
      setSearchExecutionTimeMs(null);
      const params: Record<string, any> = {
        page,
        limit,
        sort: sortBy,
      };

      // Dedicated Identifier Searches
      if (publicationNumber.trim()) params.publicationNumber = publicationNumber.trim();
      if (applicationNumber.trim()) params.applicationNumber = applicationNumber.trim();
      if (priorityNumber.trim()) params.priorityNumber = priorityNumber.trim();

      // Keyword or Boolean Search
      const activeKeyword = overrideKeyword !== undefined ? overrideKeyword : keyword;
      if (activeBooleanClauses !== null) {
        const activeClauses = activeBooleanClauses.filter((c) => c.term.trim());
        if (activeClauses.length > 0) {
          params.booleanClauses = JSON.stringify(
            activeClauses.map((c) => ({ operator: c.operator, field: c.field, term: c.term }))
          );
        }
      } else {
        if (activeKeyword.trim()) params.q = activeKeyword.trim();
      }

      // Legal & Bibliographic Filters
      if (selectedJurisdiction) params.jurisdiction = selectedJurisdiction;
      if (selectedStatus) params.legalStatus = selectedStatus;
      if (applicantOwner.trim()) params.assignee = applicantOwner.trim();
      if (pubFromDate) params.fromDate = pubFromDate;
      if (pubToDate) params.toDate = pubToDate;
      if (appFromDate) params.applicationFromDate = appFromDate;
      if (appToDate) params.applicationToDate = appToDate;
      if (ipcCode.trim()) params.ipcr = ipcCode.trim();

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
    publicationNumber,
    applicationNumber,
    priorityNumber,
    keyword,
    selectedJurisdiction,
    selectedStatus,
    applicantOwner,
    pubFromDate,
    pubToDate,
    appFromDate,
    appToDate,
    ipcCode,
    activeBooleanClauses,
    searchEngine,
  ]);

  useEffect(() => {
    fetchPatents();
  }, [fetchPatents]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveBooleanClauses(null);
    setPage(1);
    fetchPatents();
  };

  const handleBooleanSearch = (clauses: BooleanClause[]) => {
    setActiveBooleanClauses(clauses);
    setPage(1);
  };

  const handleBooleanClear = () => {
    setActiveBooleanClauses(null);
  };

  const handleResetFilters = () => {
    setPublicationNumber('');
    setApplicationNumber('');
    setPriorityNumber('');
    setKeyword('');
    setSelectedJurisdiction('');
    setSelectedStatus('');
    setApplicantOwner('');
    setPubFromDate('');
    setPubToDate('');
    setAppFromDate('');
    setAppToDate('');
    setIpcCode('');
    setSortBy('relevance');
    setActiveBooleanClauses(null);
    setPage(1);
  };

  const handleAcceptKeyword = (suggested: string) => {
    acceptKeywordSuggestion();
    setKeyword(suggested);
    setPage(1);
    fetchPatents(suggested);
  };

  const handleSelectPatent = (id: string) => {
    navigate(`/patents/${id}`, {
      state: {
        from: location.pathname,
        keyword: keyword || publicationNumber || applicationNumber,
        page,
        jurisdiction: selectedJurisdiction,
      },
    });
  };

  const hasActiveFilters = Boolean(
    publicationNumber ||
      applicationNumber ||
      priorityNumber ||
      keyword ||
      selectedJurisdiction ||
      selectedStatus ||
      applicantOwner ||
      pubFromDate ||
      pubToDate ||
      appFromDate ||
      appToDate ||
      ipcCode ||
      activeBooleanClauses !== null
  );

  return (
    <DashboardLayout activeRole="ATTORNEY">
      <div className="space-y-8 animate-fade-in">
        {/* Header Banner */}
        <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-navy-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl border border-indigo-900/50 relative overflow-hidden">
          <div className="max-w-3xl space-y-3 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-xs font-semibold backdrop-blur-md">
              <Scale size={14} />
              <span>Patent Attorney &amp; IP Professional Portal</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Patent and Legal Information Search
            </h1>
            <p className="text-sm sm:text-base text-indigo-100/90 leading-relaxed">
              Find patent records using publication identifiers, application details, filing dates, and available bibliographic legal status information.
            </p>
          </div>
        </div>

        {/* Regulatory & Information Notice Banner */}
        <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 space-y-0.5 leading-relaxed">
            <p className="font-bold">Information &amp; Legal Notice</p>
            <p className="text-amber-800/90 dark:text-amber-300/80">
              PatentFind provides bibliographic and specification records as published in the source patent dataset. It does not provide legal opinions, patentability assessments, freedom-to-operate/infringement analyses, or verified real-time fee/maintenance legal status certifications.
            </p>
          </div>
        </div>

        {/* Search Interface Panel */}
        <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-5 sm:p-6 shadow-sm space-y-6">
          {/* Mode Switcher Tabs */}
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
            <button
              type="button"
              onClick={() => setSearchMode('identifiers')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
                searchMode === 'identifiers'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              <Hash size={14} />
              <span>Patent Identifier Search</span>
            </button>

            <button
              type="button"
              onClick={() => setSearchMode('keywords')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors flex items-center gap-2 ${
                searchMode === 'keywords'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              <Search size={14} />
              <span>Full-Text Keyword Search</span>
            </button>
          </div>

          <form onSubmit={handleSearchSubmit} className="space-y-6">
            {/* Identifier Search Mode */}
            {searchMode === 'identifiers' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                    Direct Identifier Search
                  </span>
                  <span className="text-[11px] text-[var(--color-text-secondary)]">
                    Locate records directly by publication or application number
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Publication Number */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                      Publication Number / Key
                    </label>
                    <input
                      type="text"
                      value={publicationNumber}
                      onChange={(e) => setPublicationNumber(e.target.value)}
                      placeholder="e.g. IN 201911000737 A, US 11234567"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-mono font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>

                  {/* Application Number */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                      Application Number
                    </label>
                    <input
                      type="text"
                      value={applicationNumber}
                      onChange={(e) => setApplicationNumber(e.target.value)}
                      placeholder="e.g. 201631013579, 15/123456"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-mono font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>

                  {/* Priority Number */}
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                      Priority Number (if available)
                    </label>
                    <input
                      type="text"
                      value={priorityNumber}
                      onChange={(e) => setPriorityNumber(e.target.value)}
                      placeholder="e.g. 63/123456"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-mono font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Keyword Search Mode */}
            {searchMode === 'keywords' && (
              <div className="space-y-2 animate-fade-in">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                  Full-Text Keyword Search
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Search across title, abstract, applicants, inventors, and specifications (supports AND, OR, NOT, parentheses)..."
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs sm:text-sm text-[var(--color-text-primary)] placeholder-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/30 font-medium"
                  />
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]"
                  />
                </div>
                {/* Spelling correction suggestion directly below Full-Text Keyword Search */}
                <DidYouMeanBanner
                  suggestion={keywordSuggestion}
                  onAccept={handleAcceptKeyword}
                  onReject={dismissKeywordSuggestion}
                  accentColor="indigo"
                  className="mt-2"
                />
              </div>
            )}

            {/* Prominent Legal & Bibliographic Filters */}
            <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)] flex items-center gap-2">
                  <SlidersHorizontal size={14} className="text-indigo-600" />
                  <span>Legal &amp; Bibliographic Filters</span>
                </h3>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
                  >
                    <RotateCcw size={12} />
                    <span>Clear All Fields</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Jurisdiction */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Jurisdiction
                  </label>
                  <select
                    value={selectedJurisdiction}
                    onChange={(e) => setSelectedJurisdiction(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">All Jurisdictions</option>
                    {filterOptions.jurisdictions.map((j) => (
                      <option key={j} value={j}>
                        {j}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Legal Status */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Legal Status
                  </label>
                  <select
                    value={selectedStatus}
                    onChange={(e) => setSelectedStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-semibold text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  >
                    <option value="">All Statuses</option>
                    {filterOptions.legalStatuses.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Applicant / Assignee */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    Applicant / Assignee
                  </label>
                  <input
                    type="text"
                    value={applicantOwner}
                    onChange={(e) => setApplicantOwner(e.target.value)}
                    placeholder="e.g. Siemens, Apple, CSIR"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                {/* IPC Classification */}
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] mb-1">
                    IPC Code
                  </label>
                  <input
                    type="text"
                    value={ipcCode}
                    onChange={(e) => setIpcCode(e.target.value)}
                    placeholder="e.g. H01L, G06F"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs text-[var(--color-text-primary)] font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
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
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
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
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                {/* Application Date From */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Filing Date (From)
                  </label>
                  <input
                    type="date"
                    value={appFromDate}
                    onChange={(e) => setAppFromDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                {/* Application Date To */}
                <div>
                  <label className="block text-[11px] font-medium text-[var(--color-text-secondary)] mb-1">
                    Filing Date (To)
                  </label>
                  <input
                    type="date"
                    value={appToDate}
                    onChange={(e) => setAppToDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] text-xs font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs sm:text-sm rounded-xl transition-all shadow-md shadow-indigo-500/20 flex items-center gap-2"
                >
                  <Search size={14} />
                  <span>Execute Search</span>
                </button>
              </div>
            </div>
          </form>

          {/* Visual Boolean Query Builder */}
          <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Network size={15} className="text-indigo-600" />
                <span className="text-xs font-bold text-[var(--color-text-primary)]">
                  Visual Boolean Query Builder
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800">
                  Live
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowQueryBuilder(!showQueryBuilder)}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                {showQueryBuilder ? 'Collapse Builder' : 'Open Query Builder'}
              </button>
            </div>

            {showQueryBuilder && (
              <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/40 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-4">
                <p className="text-xs text-indigo-800 dark:text-indigo-200 leading-relaxed">
                  Build a structured Boolean query by adding field-specific conditions with AND, OR, and NOT operators. Click <strong>Execute Boolean Search</strong> to run the query against the patent database.
                </p>
                <BooleanQueryBuilder
                  onSearch={handleBooleanSearch}
                  onClear={handleBooleanClear}
                  accentColor="indigo"
                />
                {activeBooleanClauses !== null && (
                  <div className="flex items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 inline-block animate-pulse" />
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
              Showing {patents.length} of {total.toLocaleString()} patent records retrieved from database.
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
            <div className="inline-block animate-spin w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full" />
            <p className="text-xs font-semibold text-[var(--color-text-secondary)]">
              Locating patent filings matching identifiers and criteria...
            </p>
          </div>
        ) : patents.length === 0 ? (
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-12 text-center space-y-3">
            <div className="w-12 h-12 bg-gray-100 dark:bg-slate-800 text-[var(--color-text-secondary)] rounded-2xl flex items-center justify-center mx-auto">
              <Search size={22} />
            </div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              No matching patent records found
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] max-w-md mx-auto">
              Please check the spelling of publication or application numbers, or clear filters to view broader results.
            </p>
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700 transition-colors"
              >
                Clear Search Fields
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

export default AttorneyDashboardPage;
