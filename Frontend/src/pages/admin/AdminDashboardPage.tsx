import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  UploadCloud,
  FileSearch,
  Database,
  ArrowRight,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
  Globe,
  Tag,
  Zap,
  Cpu,
} from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '../../components/layout/AdminLayout';
import { apiClient } from '../../lib/apiClient';

interface PatentStats {
  totalPatents: number;
  recentlyAdded: number;
  fullTextCount: number;
  dbStatus: {
    state: string;
    databaseName: string;
    modelsLoaded: number;
  };
  topJurisdictions: Array<{ _id: string; count: number }>;
  legalStatuses: Array<{ _id: string; count: number }>;
}

const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<PatentStats | null>(null);
  const [indexStatus, setIndexStatus] = useState<any>(null);
  const [workerStatus, setWorkerStatus] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isRebuilding, setIsRebuilding] = useState<boolean>(false);

  const fetchStats = async () => {
    try {
      setError(null);
      const [statsRes, indexRes, workerRes] = await Promise.allSettled([
        apiClient.get('/admin/patents/stats'),
        apiClient.get('/admin/search-index/status'),
        apiClient.get('/admin/worker-pool/status'),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value.data?.success) {
        setStats(statsRes.value.data.data);
      }
      if (indexRes.status === 'fulfilled' && indexRes.value.data?.success) {
        setIndexStatus(indexRes.value.data.data);
      }
      if (workerRes.status === 'fulfilled' && workerRes.value.data?.success) {
        setWorkerStatus(workerRes.value.data.data);
      }
    } catch (err: any) {
      console.error('Failed to load patent statistics:', err);
      setError(err?.response?.data?.message || 'Failed to load patent statistics.');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchStats();
  };

  const handleRebuildIndex = async () => {
    if (!window.confirm('Trigger a background rebuild of the persistent inverted index?')) return;
    try {
      setIsRebuilding(true);
      const res = await apiClient.post('/admin/search-index/rebuild');
      toast.success(res.data?.message || 'Inverted index rebuild initiated');
      setTimeout(fetchStats, 2000);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to trigger rebuild');
    } finally {
      setIsRebuilding(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-8 animate-fade-in">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border)]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
              Administrative Dashboard
            </h1>
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              System overview, live database metrics, and patent management actions.
            </p>
          </div>
          <button
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-primary)] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-sm disabled:opacity-50"
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-blue-600' : ''} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh Metrics'}</span>
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-start gap-3">
            <AlertCircle size={20} className="text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-800 dark:text-red-300">
                Error Loading System Stats
              </p>
              <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {/* Live Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {/* Total Patents */}
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Total Patents
              </span>
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                <FileText size={20} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-extrabold text-[var(--color-text-primary)]">
                {isLoading ? '...' : (stats?.totalPatents ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-[var(--color-text-secondary)] ml-2">documents</span>
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-secondary)] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              Live records in MongoDB Atlas
            </div>
          </div>

          {/* Recently Added */}
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Recently Added
              </span>
              <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                <Clock size={20} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-extrabold text-[var(--color-text-primary)]">
                {isLoading ? '...' : (stats?.recentlyAdded ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-[var(--color-text-secondary)] ml-2">in last 30 days</span>
            </div>
            <div className="mt-2 text-xs text-purple-600 dark:text-purple-400 flex items-center gap-1">
              <TrendingUp size={13} />
              Recent uploads &amp; CSV batches
            </div>
          </div>

          {/* Full-Text Records */}
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Full-Text Available
              </span>
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Layers size={20} />
              </div>
            </div>
            <div className="mt-4">
              <span className="text-3xl font-extrabold text-[var(--color-text-primary)]">
                {isLoading ? '...' : (stats?.fullTextCount ?? 0).toLocaleString()}
              </span>
              <span className="text-xs text-[var(--color-text-secondary)] ml-2">indexed</span>
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-secondary)]">
              Full description &amp; claims available
            </div>
          </div>

          {/* Database Status */}
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Cluster Status
              </span>
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                <Database size={20} />
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <CheckCircle2 size={24} className="text-emerald-500" />
              <span className="text-xl font-bold text-[var(--color-text-primary)]">
                {isLoading ? 'Checking...' : stats?.dbStatus?.state || 'Connected'}
              </span>
            </div>
            <div className="mt-2 text-xs text-[var(--color-text-secondary)] flex items-center justify-between">
              <span>Database:</span>
              <span className="font-mono text-blue-600 dark:text-blue-400 font-semibold">
                {stats?.dbStatus?.databaseName || 'patentfind'}
              </span>
            </div>
          </div>
        </div>

        {/* Persistent Search Index Status Card */}
        <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Zap size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Persistent Inverted Search Index
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    indexStatus?.isReady
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : indexStatus?.isBuilding
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 animate-pulse'
                      : 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-gray-300'
                  }`}
                >
                  {indexStatus?.isBuilding
                    ? 'BUILDING'
                    : indexStatus?.isReady
                    ? 'ACTIVE & READY'
                    : 'INITIALIZING'}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                {indexStatus?.isReady ? (
                  <>
                    Indexed <strong>{(indexStatus.documentCount || 0).toLocaleString()}</strong> patent documents across{' '}
                    <strong>{(indexStatus.totalTerms || 0).toLocaleString()}</strong> unique normalized terms with TF-IDF field weights.
                  </>
                ) : (
                  'Search index status is currently being retrieved from database...'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRebuildIndex}
            disabled={isRebuilding || indexStatus?.isBuilding}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-slate-100 dark:hover:bg-slate-800 text-[var(--color-text-primary)] transition-colors shadow-xs disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={13} className={isRebuilding || indexStatus?.isBuilding ? 'animate-spin text-indigo-600' : ''} />
            <span>{isRebuilding || indexStatus?.isBuilding ? 'Rebuilding Index...' : 'Rebuild Index'}</span>
          </button>
        </div>

        {/* Multi-Process Worker Pool Status Card */}
        <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Cpu size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  OS Multi-Process Search Worker Pool
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    workerStatus?.isInitialized
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-gray-100 text-gray-700 dark:bg-slate-800 dark:text-gray-300'
                  }`}
                >
                  {workerStatus?.isInitialized
                    ? `${workerStatus.readyWorkers || 0} / ${workerStatus.totalWorkers || 0} WORKERS READY`
                    : 'INITIALIZING POOL'}
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                Isolated child processes running via Node.js <code>child_process.fork()</code> with structured IPC messaging.{' '}
                Handled <strong>{(workerStatus?.totalRequestsHandled || 0).toLocaleString()}</strong> search queries | Avg Response:{' '}
                <strong>{workerStatus?.averageResponseTimeMs || 0}ms</strong> | Restarts: <strong>{workerStatus?.totalWorkerRestarts || 0}</strong>
              </p>
            </div>
          </div>
        </div>

        {/* 3 Prominent Navigation Cards */}
        <div>
          <h2 className="text-lg font-bold text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
            <span>Administrative Controls &amp; Workflows</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1: Upload Patents */}
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 flex flex-col justify-between hover:border-blue-500/50 hover:shadow-lg transition-all group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-md shadow-blue-600/20 group-hover:scale-105 transition-transform">
                  <UploadCloud size={24} />
                </div>
                <h3 className="text-lg font-bold text-[var(--color-text-primary)] group-hover:text-blue-600 transition-colors">
                  Upload Patents
                </h3>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2 leading-relaxed">
                  Add single patent records manually with all 31 supported fields, or batch import
                  large CSV datasets with automatic schema column mapping, duplicate detection, and
                  row-level validation.
                </p>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                    <span>Single manual patent entry</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                    <span>Bulk CSV parsing and preview</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                    <span>Pre-import validation &amp; error reports</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--color-border)]">
                <Link
                  to="/admin/upload"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-600/20 transition-all"
                >
                  <span>Go to Upload</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>

            {/* Card 2: Manage Patents */}
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 flex flex-col justify-between hover:border-blue-500/50 hover:shadow-lg transition-all group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-navy-800 dark:bg-slate-800 text-white flex items-center justify-center mb-5 shadow-md shadow-navy-900/20 group-hover:scale-105 transition-transform">
                  <FileSearch size={24} className="text-blue-400" />
                </div>
                <h3 className="text-lg font-bold text-[var(--color-text-primary)] group-hover:text-blue-600 transition-colors">
                  Manage Patents
                </h3>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2 leading-relaxed">
                  Search through the patent catalog using multi-field text queries (title, abstract,
                  applicant, inventor) with 12 dynamic filters, inspect full records, and manage or
                  safely delete patents.
                </p>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-navy-500"></span>
                    <span>Text search &amp; 12 filter panel</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-navy-500"></span>
                    <span>Detailed view for 31 attributes</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-navy-500"></span>
                    <span>Safe soft-delete with audit logging</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--color-border)]">
                <Link
                  to="/admin/patents"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] hover:bg-slate-50 dark:hover:bg-slate-800 text-[var(--color-text-primary)] font-semibold text-sm shadow-sm transition-all"
                >
                  <span>Manage Catalog</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>

            {/* Card 3: Database Overview */}
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 flex flex-col justify-between hover:border-blue-500/50 hover:shadow-lg transition-all group">
              <div>
                <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center mb-5 shadow-md shadow-emerald-600/20 group-hover:scale-105 transition-transform">
                  <Database size={24} />
                </div>
                <h3 className="text-lg font-bold text-[var(--color-text-primary)] group-hover:text-emerald-600 transition-colors">
                  Database Overview
                </h3>
                <p className="text-sm text-[var(--color-text-secondary)] mt-2 leading-relaxed">
                  Real-time database analytics from MongoDB Atlas `patentfind`. View distribution of
                  jurisdictions, legal statuses, and index coverage.
                </p>

                {/* Top Jurisdictions Table */}
                <div className="mt-4">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] block mb-1.5">
                    Top Jurisdictions
                  </span>
                  {stats?.topJurisdictions && stats.topJurisdictions.length > 0 ? (
                    <div className="rounded-xl border border-[var(--color-border)] overflow-hidden bg-slate-50/50 dark:bg-slate-800/20">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[var(--color-border)] bg-slate-100/70 dark:bg-slate-800/60 text-[var(--color-text-secondary)]">
                            <th className="text-left font-semibold px-3 py-1">Jurisdiction</th>
                            <th className="text-right font-semibold px-3 py-1">Patents</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {stats.topJurisdictions.slice(0, 5).map((j) => (
                            <tr key={j._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                              <td className="px-3 py-1 font-mono font-bold text-[var(--color-text-primary)]">
                                {j._id}
                              </td>
                              <td className="px-3 py-1 text-right font-semibold text-blue-600 dark:text-blue-400">
                                {j.count.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--color-text-secondary)] italic">
                      No patent data yet. Upload patents to populate jurisdiction breakdown.
                    </p>
                  )}
                </div>

                {/* Legal Status Chips */}
                <div className="mt-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] block mb-1.5">
                    Status Breakdown
                  </span>
                  {stats?.legalStatuses && stats.legalStatuses.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {stats.legalStatuses.slice(0, 4).map((s) => (
                        <span
                          key={s._id}
                          className="px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        >
                          {s._id}: <strong>{s.count.toLocaleString()}</strong>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--color-text-secondary)] italic">
                      Status breakdown available after patent import.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[var(--color-border)]">
                <Link
                  to="/admin/patents"
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] hover:bg-slate-50 dark:hover:bg-slate-800 text-[var(--color-text-primary)] font-semibold text-sm shadow-sm transition-all"
                >
                  <span>Explore Database</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Helper Banner */}
        <div className="p-6 rounded-2xl bg-gradient-to-r from-blue-900 to-[#07162E] text-white border border-blue-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h4 className="font-bold text-base sm:text-lg flex items-center gap-2">
              <span>Ready to expand the patent database?</span>
            </h4>
            <p className="text-xs sm:text-sm text-blue-200 max-w-xl">
              You can import CSV files exported from The Lens, USPTO, EPO, Google Patents, or other
              intellectual property repositories. PatentFind will automatically map the 31 schema attributes.
            </p>
          </div>
          <Link
            to="/admin/upload"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-semibold text-sm shadow-md transition-colors shrink-0"
          >
            <UploadCloud size={16} />
            <span>Upload New Patents</span>
          </Link>
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminDashboardPage;
