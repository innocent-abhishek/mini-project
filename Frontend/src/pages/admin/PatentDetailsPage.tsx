import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Trash2,
  Calendar,
  Building,
  User,
  Shield,
  Layers,
  Database,
  Tag,
  Clock,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Share2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '../../components/layout/AdminLayout';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { useAuth } from '../../contexts/AuthContext';
import { apiClient } from '../../lib/apiClient';

interface FullPatent {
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
  lensId?: string;

  applicationNumber?: string;
  applicationDate?: string;
  filingYear?: number;
  priorityNumbers?: string[];
  priorityDate?: string;

  applicants?: string[];
  inventors?: string[];
  owners?: string[];

  ipcClassifications?: string[];
  cpcClassifications?: string[];
  nationalClassifications?: string[];
  legalStatus?: string;

  citedByPatentCount?: number;
  citesPatentCount?: number;
  simpleFamilySize?: number;
  extendedFamilySize?: number;
  simpleFamilyId?: string;
  extendedFamilyId?: string;

  originalPatentUrl?: string;
  fullTextAvailable?: boolean;
  documentType?: string;
  language?: string;

  createdAt?: string;
  updatedAt?: string;
}

const PatentDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  const [patent, setPatent] = useState<FullPatent | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Delete modal state (strictly for Admin role)
  const [showDeleteModal, setShowDeleteModal] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  useEffect(() => {
    const fetchPatent = async () => {
      try {
        setIsLoading(true);
        setError(null);
        // Use admin endpoint for ADMIN role, common patents endpoint for other roles
        const endpoint = user?.role === 'ADMIN' ? `/admin/patents/${id}` : `/patents/${id}`;
        const res = await apiClient.get(endpoint);
        if (res.data?.success) {
          setPatent(res.data.data);
        }
      } catch (err: any) {
        console.error('Failed to load patent details:', err);
        setError(err?.response?.data?.message || 'Patent record not found.');
      } finally {
        setIsLoading(false);
      }
    };

    if (id) {
      fetchPatent();
    }
  }, [id, user?.role]);

  // Navigate back preserving search, filter, and pagination state
  const handleBackToSearch = () => {
    if (location.state?.from) {
      navigate(location.state.from, { state: location.state });
    } else if (user?.role === 'STUDENT') {
      navigate('/student/dashboard', { state: location.state });
    } else if (user?.role === 'RESEARCHER') {
      navigate('/researcher/dashboard', { state: location.state });
    } else if (user?.role === 'ATTORNEY') {
      navigate('/attorney/dashboard', { state: location.state });
    } else {
      navigate('/admin/patents', { state: location.state });
    }
  };

  // Delete handler (strictly for Admin role)
  const handleDeletePatent = async () => {
    if (!id || user?.role !== 'ADMIN') return;
    try {
      setIsDeleting(true);
      const res = await apiClient.delete(`/admin/patents/${id}`);
      if (res.data?.success) {
        toast.success('Patent deleted successfully.');
        navigate('/admin/patents', { state: location.state });
      }
    } catch (err: any) {
      console.error('Delete failed:', err);
      toast.error(err?.response?.data?.message || 'Failed to delete patent.');
    } finally {
      setIsDeleting(false);
    }
  };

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

  const rawAbstract = (patent?.abstract || patent?.Abstract || '').trim();
  const hasAbstract = Boolean(
    rawAbstract &&
    rawAbstract !== '-' &&
    rawAbstract.toLowerCase() !== 'null' &&
    rawAbstract.toLowerCase() !== 'undefined'
  );
  const abstractContent = hasAbstract ? rawAbstract : null;
  const patentTitle = patent?.title || patent?.Title || 'Untitled Patent';

  const LayoutWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    if (user?.role === 'ADMIN') {
      return <AdminLayout>{children}</AdminLayout>;
    }
    return (
      <DashboardLayout activeRole={user?.role || 'STUDENT'}>
        {children}
      </DashboardLayout>
    );
  };

  return (
    <LayoutWrapper>
      <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
        {/* Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[var(--color-border)]">
          <button
            onClick={handleBackToSearch}
            className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-blue-600 transition-colors"
          >
            <ArrowLeft size={16} />
            <span>{user?.role === 'ADMIN' ? 'Back to Patent Catalog' : 'Back to Search Results'}</span>
          </button>

          <div className="flex items-center gap-3">
            {patent?.originalPatentUrl && /^https?:\/\//i.test(patent.originalPatentUrl) && (
              <a
                href={patent.originalPatentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
              >
                <span>View Original Patent</span>
                <ExternalLink size={13} />
              </a>
            )}

            {user?.role === 'ADMIN' && (
              <button
                onClick={() => setShowDeleteModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold transition-colors"
              >
                <Trash2 size={14} />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>

        {/* Loading State */}
        {isLoading && (
          <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-16 text-center">
            <div className="inline-block animate-spin w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full mb-3"></div>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Loading patent specifications...
            </p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="bg-[var(--color-surface)] rounded-2xl border border-red-200 dark:border-red-900/50 p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <AlertTriangle size={24} />
            </div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              Patent Not Found
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">{error}</p>
            <button
              onClick={handleBackToSearch}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
            >
              Return to Catalog
            </button>
          </div>
        )}

        {/* Patent Details Content */}
        {!isLoading && patent && (
          <div className="space-y-6">
            {/* Header Card */}
            <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                {patent.jurisdiction && (
                  <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-mono">
                    {patent.jurisdiction}
                  </span>
                )}
                {patent.publicationNumber && (
                  <span className="text-sm font-mono font-bold text-[var(--color-text-primary)]">
                    {patent.publicationNumber}
                  </span>
                )}
                {patent.kindCode && (
                  <span className="text-xs font-mono text-[var(--color-text-secondary)]">
                    ({patent.kindCode})
                  </span>
                )}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getStatusColor(
                    patent.legalStatus
                  )}`}
                >
                  {patent.legalStatus || 'ACTIVE'}
                </span>
                {patent.fullTextAvailable && (
                  <span className="px-2.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                    <Layers size={11} />
                    Full-Text Available
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--color-text-primary)] leading-snug">
                {patentTitle}
              </h1>

              {/* Abstract Section — Displayed Immediately Below Patent Title */}
              <div className="pt-3 pb-1 border-t border-[var(--color-border)] space-y-2">
                <div className="flex items-center gap-2">
                  <FileText size={15} className="text-blue-600 dark:text-blue-400" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                    Abstract
                  </h2>
                </div>
                {abstractContent ? (
                  <p className="text-sm text-[var(--color-text-primary)] leading-relaxed whitespace-pre-line break-words max-w-none bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-[var(--color-border)]">
                    {abstractContent}
                  </p>
                ) : (
                  <p className="text-sm italic text-[var(--color-text-secondary)] bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-[var(--color-border)]">
                    Abstract not available in the source dataset.
                  </p>
                )}
              </div>

              {/* Identification Sub-Bar */}
              <div className="pt-2 border-t border-[var(--color-border)] flex flex-wrap items-center gap-6 text-xs text-[var(--color-text-secondary)]">
                {patent.publicationDate && (
                  <div className="flex items-center gap-1.5">
                    <Calendar size={13} className="text-blue-600" />
                    <span>Published: <strong>{patent.publicationDate}</strong></span>
                  </div>
                )}
                {patent.applicationDate && (
                  <div className="flex items-center gap-1.5">
                    <Clock size={13} className="text-purple-600" />
                    <span>Filed: <strong>{patent.applicationDate}</strong></span>
                  </div>
                )}
                {patent.lensId && (
                  <div className="flex items-center gap-1.5 font-mono">
                    <span>Lens ID: {patent.lensId}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Attributes Grid (Categorized Cards) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Card 1: Publication & Identification */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] pb-2 border-b border-[var(--color-border)]">
                  Publication &amp; Identifiers
                </h3>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Jurisdiction</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.jurisdiction || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Publication Number</dt>
                    <dd className="font-mono font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.publicationNumber || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Publication Date</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.publicationDate || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Publication Year</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.publicationYear || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Kind Code</dt>
                    <dd className="font-mono font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.kindCode || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Display Key</dt>
                    <dd className="font-mono font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.displayKey || 'N/A'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[var(--color-text-secondary)]">Lens ID</dt>
                    <dd className="font-mono text-[var(--color-text-primary)] mt-0.5">
                      {patent.lensId || 'N/A'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[var(--color-text-secondary)]">Original Patent Source</dt>
                    <dd className="text-[var(--color-text-primary)] mt-0.5 break-all">
                      {patent.originalPatentUrl && /^https?:\/\//i.test(patent.originalPatentUrl) ? (
                        <a
                          href={patent.originalPatentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 font-mono text-[11px]"
                        >
                          <span>{patent.originalPatentUrl}</span>
                          <ExternalLink size={11} />
                        </a>
                      ) : (
                        <span className="italic text-[var(--color-text-secondary)]">
                          Source URL not available in dataset
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Card 2: Application & Priority */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] pb-2 border-b border-[var(--color-border)]">
                  Application &amp; Priority Timeline
                </h3>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Application Number</dt>
                    <dd className="font-mono font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.applicationNumber || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Application Date</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.applicationDate || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Filing Year</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.filingYear || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Earliest Priority Date</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.priorityDate || 'N/A'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[var(--color-text-secondary)]">Priority Numbers</dt>
                    <dd className="font-mono text-[var(--color-text-primary)] mt-0.5">
                      {patent.priorityNumbers && patent.priorityNumbers.length > 0
                        ? patent.priorityNumbers.join(', ')
                        : 'N/A'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Card 3: People & Organizations */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] pb-2 border-b border-[var(--color-border)]">
                  People &amp; Organizations
                </h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5 text-[var(--color-text-secondary)] mb-1">
                      <Building size={13} className="text-blue-600" />
                      <span className="font-semibold">Applicants / Assignees</span>
                    </div>
                    {patent.applicants && patent.applicants.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {patent.applicants.map((a, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 font-medium"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[var(--color-text-secondary)] italic">Not specified</p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5 text-[var(--color-text-secondary)] mb-1">
                      <User size={13} className="text-purple-600" />
                      <span className="font-semibold">Inventors</span>
                    </div>
                    {patent.inventors && patent.inventors.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {patent.inventors.map((inv, i) => (
                          <span
                            key={i}
                            className="px-2.5 py-1 rounded-lg bg-purple-50 dark:bg-purple-950/30 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-medium"
                          >
                            {inv}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[var(--color-text-secondary)] italic">Not specified</p>
                    )}
                  </div>

                  {patent.owners && patent.owners.length > 0 && (
                    <div>
                      <div className="text-[var(--color-text-secondary)] font-semibold mb-1">
                        Owners / Current Assignees
                      </div>
                      <p className="font-medium text-[var(--color-text-primary)]">
                        {patent.owners.join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Card 4: Classifications & Legal */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] pb-2 border-b border-[var(--color-border)]">
                  Classifications &amp; Legal Status
                </h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <span className="text-[var(--color-text-secondary)] font-semibold block mb-1">
                      IPC Classifications
                    </span>
                    {patent.ipcClassifications && patent.ipcClassifications.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {patent.ipcClassifications.map((c, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded font-mono text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[var(--color-text-secondary)] italic">None recorded</p>
                    )}
                  </div>

                  <div>
                    <span className="text-[var(--color-text-secondary)] font-semibold block mb-1">
                      CPC Classifications
                    </span>
                    {patent.cpcClassifications && patent.cpcClassifications.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {patent.cpcClassifications.map((c, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded font-mono text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                          >
                            {c}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[var(--color-text-secondary)] italic">None recorded</p>
                    )}
                  </div>

                  <div>
                    <span className="text-[var(--color-text-secondary)] font-semibold block mb-1">
                      Legal Status
                    </span>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider ${getStatusColor(
                        patent.legalStatus
                      )}`}
                    >
                      {patent.legalStatus || 'ACTIVE'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Card 5: Citations & Patent Family */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] pb-2 border-b border-[var(--color-border)]">
                  Citations &amp; Patent Family
                </h3>
                <dl className="grid grid-cols-2 gap-4 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-text-secondary)]">Cited By Count</dt>
                    <dd className="text-xl font-bold text-blue-600 dark:text-blue-400 mt-1">
                      {patent.citedByPatentCount ?? 0}
                    </dd>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-[var(--color-border)]">
                    <dt className="text-[var(--color-text-secondary)]">Cites Count</dt>
                    <dd className="text-xl font-bold text-purple-600 dark:text-purple-400 mt-1">
                      {patent.citesPatentCount ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Simple Family Size</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.simpleFamilySize ?? 1}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Extended Family Size</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.extendedFamilySize ?? 1}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Simple Family ID</dt>
                    <dd className="font-mono text-[var(--color-text-primary)] mt-0.5">
                      {patent.simpleFamilyId || 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Extended Family ID</dt>
                    <dd className="font-mono text-[var(--color-text-primary)] mt-0.5">
                      {patent.extendedFamilyId || 'N/A'}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Card 6: Record System Audit */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] pb-2 border-b border-[var(--color-border)]">
                  System Audit &amp; Metadata
                </h3>
                <dl className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Document Type</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.documentType || 'Patent'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Language</dt>
                    <dd className="font-semibold text-[var(--color-text-primary)] mt-0.5">
                      {patent.language || 'en'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Record Created</dt>
                    <dd className="text-[var(--color-text-primary)] mt-0.5">
                      {patent.createdAt ? new Date(patent.createdAt).toLocaleString() : 'N/A'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--color-text-secondary)]">Last Updated</dt>
                    <dd className="text-[var(--color-text-primary)] mt-0.5">
                      {patent.updatedAt ? new Date(patent.updatedAt).toLocaleString() : 'N/A'}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[var(--color-text-secondary)]">Database Object ID</dt>
                    <dd className="font-mono text-[11px] text-slate-400 mt-0.5">{patent._id}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal (Admin only) */}
        {user?.role === 'ADMIN' && showDeleteModal && (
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
                  Are you sure you want to delete patent record{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    "{patent?.title}"
                  </strong>
                  ? This will soft-delete the record in MongoDB Atlas and log an administrative audit event.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setShowDeleteModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border)] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeletePatent}
                  className="px-5 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-md shadow-red-600/20 transition-all disabled:opacity-50"
                >
                  {isDeleting ? 'Deleting...' : 'Delete Patent'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </LayoutWrapper>
  );
};

export default PatentDetailsPage;
