import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  FileSpreadsheet,
  ArrowRight,
  Info,
  Check,
  X,
  HelpCircle,
  Layers,
  Search,
  ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';
import AdminLayout from '../../components/layout/AdminLayout';
import { apiClient } from '../../lib/apiClient';

interface ValidationResult {
  filename: string;
  fileSize: number;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  dateConvention?: 'DMY' | 'MDY';
  ambiguousDatesCount?: number;
  hasAmbiguousDates?: boolean;
  mappedColumns: Array<{ csvHeader: string; schemaKey: string; label: string }>;
  unknownColumns: string[];
  missingRequiredColumns: string[];
  errors: Array<{
    row: number;
    column: string;
    value: string;
    reason: string;
    suggestion: string;
  }>;
  canImport: boolean;
  preview: any[];
  allRows?: any[];
}

interface ImportSummary {
  importedCount: number;
  duplicatesSkipped: number;
  rejectedCount: number;
  importTimestamp: string;
  status: string;
  totalPatentsInDb: number;
}

const initialSinglePatentState = {
  // Basic Information
  title: '',
  abstract: '',
  jurisdiction: 'US',
  publicationNumber: '',
  publicationDate: '',
  publicationYear: new Date().getFullYear(),
  kindCode: '',
  displayKey: '',
  lensId: '',

  // Application & Priority
  applicationNumber: '',
  applicationDate: '',
  filingYear: new Date().getFullYear(),
  priorityNumbers: '',
  priorityDate: '',

  // People & Organizations
  applicants: '',
  inventors: '',
  owners: '',

  // Classifications & Legal
  ipcClassifications: '',
  cpcClassifications: '',
  nationalClassifications: '',
  legalStatus: 'ACTIVE',

  // Citations & Family
  citedByPatentCount: 0,
  citesPatentCount: 0,
  simpleFamilySize: 1,
  extendedFamilySize: 1,
  simpleFamilyId: '',
  extendedFamilyId: '',

  // Additional Details
  originalPatentUrl: '',
  fullTextAvailable: false,
  documentType: 'Patent',
  language: 'en',
};

const UploadPatentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');

  // Single upload form state
  const [singleForm, setSingleForm] = useState(initialSinglePatentState);
  const [isSingleSubmitting, setIsSingleSubmitting] = useState(false);
  const [createdPatentId, setCreatedPatentId] = useState<string | null>(null);

  // Bulk CSV state
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [permitPartial, setPermitPartial] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  // Helper for single patent changes
  const handleSingleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setSingleForm((prev) => ({ ...prev, [name]: checked }));
    } else if (type === 'number') {
      setSingleForm((prev) => ({ ...prev, [name]: value === '' ? '' : Number(value) }));
    } else {
      setSingleForm((prev) => ({ ...prev, [name]: value }));
    }
  };

  // Submit single patent
  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.title.trim()) {
      toast.error('Patent Title is required.');
      return;
    }

    try {
      setIsSingleSubmitting(true);
      setCreatedPatentId(null);

      // Format payload for API
      const payload: Record<string, any> = {
        title: singleForm.title.trim(),
        abstract: singleForm.abstract.trim() || undefined,
        jurisdiction: singleForm.jurisdiction.trim().toUpperCase() || 'US',
        publicationNumber: singleForm.publicationNumber.trim() || undefined,
        publicationDate: singleForm.publicationDate || undefined,
        publicationYear: singleForm.publicationYear ? Number(singleForm.publicationYear) : undefined,
        kindCode: singleForm.kindCode.trim() || undefined,
        displayKey: singleForm.displayKey.trim() || undefined,
        lensId: singleForm.lensId.trim() || undefined,

        applicationNumber: singleForm.applicationNumber.trim() || undefined,
        applicationDate: singleForm.applicationDate || undefined,
        filingYear: singleForm.filingYear ? Number(singleForm.filingYear) : undefined,
        priorityDate: singleForm.priorityDate || undefined,
        priorityNumbers: singleForm.priorityNumbers
          ? singleForm.priorityNumbers.split(',').map((s) => s.trim()).filter(Boolean)
          : [],

        applicants: singleForm.applicants
          ? singleForm.applicants.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        inventors: singleForm.inventors
          ? singleForm.inventors.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        owners: singleForm.owners
          ? singleForm.owners.split(',').map((s) => s.trim()).filter(Boolean)
          : [],

        ipcClassifications: singleForm.ipcClassifications
          ? singleForm.ipcClassifications.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        cpcClassifications: singleForm.cpcClassifications
          ? singleForm.cpcClassifications.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        nationalClassifications: singleForm.nationalClassifications
          ? singleForm.nationalClassifications.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
        legalStatus: singleForm.legalStatus || 'ACTIVE',

        citedByPatentCount: Number(singleForm.citedByPatentCount) || 0,
        citesPatentCount: Number(singleForm.citesPatentCount) || 0,
        simpleFamilySize: Number(singleForm.simpleFamilySize) || 1,
        extendedFamilySize: Number(singleForm.extendedFamilySize) || 1,
        simpleFamilyId: singleForm.simpleFamilyId.trim() || undefined,
        extendedFamilyId: singleForm.extendedFamilyId.trim() || undefined,

        originalPatentUrl: singleForm.originalPatentUrl.trim() || undefined,
        fullTextAvailable: Boolean(singleForm.fullTextAvailable),
        documentType: singleForm.documentType.trim() || 'Patent',
        language: singleForm.language.trim() || 'en',
      };

      const res = await apiClient.post('/admin/patents', payload);
      if (res.data?.success) {
        toast.success('Patent uploaded successfully!');
        setCreatedPatentId(res.data.data?._id || 'created');
        setSingleForm(initialSinglePatentState);
      }
    } catch (err: any) {
      console.error('Failed to create patent:', err);
      toast.error(err?.response?.data?.message || 'Failed to create patent record.');
    } finally {
      setIsSingleSubmitting(false);
    }
  };

  // Date format convention for ambiguous dates
  const [dateConvention, setDateConvention] = useState<'DMY' | 'MDY'>('DMY');

  // Handle CSV file selection
  const handleFileSelect = (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Invalid file format. Please upload a .csv file (Excel, Word, JSON, and PDF files are not supported).');
      return;
    }
    setCsvFile(file);
    setValidationResult(null);
    setValidationError(null);
    setImportSummary(null);
    validateCsvFile(file, dateConvention);
  };

  // Validate CSV file against backend
  const validateCsvFile = async (file: File, convention: 'DMY' | 'MDY' = dateConvention) => {
    try {
      setIsValidating(true);
      setValidationError(null);

      const formData = new FormData();
      formData.append('file', file);
      formData.append('dateConvention', convention);

      const res = await apiClient.post('/admin/patents/validate-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success) {
        setValidationResult(res.data.data);
        if (res.data.data.invalidRows === 0 && res.data.data.validRows > 0) {
          toast.success(`Validated ${res.data.data.totalRows} rows. Ready for import!`);
        } else if (res.data.data.validRows > 0) {
          toast(`Validation found ${res.data.data.invalidRows} issue(s). Review errors below.`);
        } else {
          toast.error('Validation failed: 0 valid records found in CSV file.');
        }
      }
    } catch (err: any) {
      console.error('CSV validation error:', err);
      const msg = err?.response?.data?.message || 'Failed to parse and validate CSV file.';
      setValidationError(msg);
      toast.error(msg);
    } finally {
      setIsValidating(false);
    }
  };

  const handleDateConventionChange = (newConv: 'DMY' | 'MDY') => {
    setDateConvention(newConv);
    if (csvFile) {
      validateCsvFile(csvFile, newConv);
    }
  };

  // Commit CSV import
  const handleImportCommit = async () => {
    if (!csvFile && !validationResult) {
      toast.error('No validated CSV file to import.');
      return;
    }

    try {
      setIsImporting(true);
      setImportSummary(null);

      const formData = new FormData();
      if (csvFile) {
        formData.append('file', csvFile);
      }
      formData.append('permitPartial', String(permitPartial));
      formData.append('dateConvention', dateConvention);

      const res = await apiClient.post('/admin/patents/import-csv', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data?.success) {
        setImportSummary(res.data.data);
        toast.success(res.data.message || 'Import completed successfully!');
      }
    } catch (err: any) {
      console.error('CSV Import error:', err);
      toast.error(err?.response?.data?.message || 'Bulk import failed.');
    } finally {
      setIsImporting(false);
    }
  };

  const resetBulkState = () => {
    setCsvFile(null);
    setValidationResult(null);
    setValidationError(null);
    setImportSummary(null);
  };

  return (
    <AdminLayout>
      <div className="space-y-6 animate-fade-in max-w-5xl mx-auto">
        {/* Page Header */}
        <div className="pb-2 border-b border-[var(--color-border)]">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--color-text-primary)] tracking-tight">
            Upload Patents
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Add individual patents or upload CSV files in bulk to expand the PatentFind database.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-[var(--color-border)]">
          <button
            onClick={() => setActiveTab('single')}
            className={`flex items-center gap-2 py-3 px-6 text-sm font-semibold border-b-2 transition-all ${
              activeTab === 'single'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <FileText size={16} />
            <span>Single Patent Entry</span>
          </button>
          <button
            onClick={() => setActiveTab('bulk')}
            className={`flex items-center gap-2 py-3 px-6 text-sm font-semibold border-b-2 transition-all ${
              activeTab === 'bulk'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <UploadCloud size={16} />
            <span>Bulk CSV Import</span>
          </button>
        </div>

        {/* -------------------- TAB 1: SINGLE PATENT ENTRY -------------------- */}
        {activeTab === 'single' && (
          <div className="space-y-6">
            {createdPatentId && (
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                      Patent Created Successfully!
                    </p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      The document has been persisted to MongoDB Atlas and indexed.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/admin/patents/${createdPatentId}`}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                  >
                    View Details
                  </Link>
                  <button
                    onClick={() => setCreatedPatentId(null)}
                    className="p-1.5 text-emerald-700 hover:text-emerald-900"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSingleSubmit} className="space-y-8">
              {/* Section 1: Basic Information */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-border)]">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    1. Publication &amp; Invention Details
                  </h2>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Patent Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="title"
                      value={singleForm.title}
                      onChange={handleSingleChange}
                      required
                      placeholder="e.g. Deep Neural Network Optimization for Real-Time Edge Processing"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Abstract / Description Summary
                    </label>
                    <textarea
                      name="abstract"
                      rows={4}
                      value={singleForm.abstract}
                      onChange={handleSingleChange}
                      placeholder="Provide a comprehensive abstract or summary of the invention..."
                      className="input-field"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Jurisdiction
                      </label>
                      <input
                        type="text"
                        name="jurisdiction"
                        value={singleForm.jurisdiction}
                        onChange={handleSingleChange}
                        placeholder="US, EP, WO, IN, JP"
                        className="input-field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Publication Number
                      </label>
                      <input
                        type="text"
                        name="publicationNumber"
                        value={singleForm.publicationNumber}
                        onChange={handleSingleChange}
                        placeholder="e.g. US11234567"
                        className="input-field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Kind Code
                      </label>
                      <input
                        type="text"
                        name="kindCode"
                        value={singleForm.kindCode}
                        onChange={handleSingleChange}
                        placeholder="e.g. A1, B2"
                        className="input-field"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Publication Date
                      </label>
                      <input
                        type="date"
                        name="publicationDate"
                        value={singleForm.publicationDate}
                        onChange={handleSingleChange}
                        className="input-field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Publication Year
                      </label>
                      <input
                        type="number"
                        name="publicationYear"
                        value={singleForm.publicationYear}
                        onChange={handleSingleChange}
                        min={1800}
                        max={2050}
                        className="input-field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Display Key
                      </label>
                      <input
                        type="text"
                        name="displayKey"
                        value={singleForm.displayKey}
                        onChange={handleSingleChange}
                        placeholder="e.g. US 11234567 B2"
                        className="input-field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                        Lens ID
                      </label>
                      <input
                        type="text"
                        name="lensId"
                        value={singleForm.lensId}
                        onChange={handleSingleChange}
                        placeholder="e.g. 012-345-678-901-234"
                        className="input-field"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 2: Application & Priority */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-border)]">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    2. Application &amp; Priority Timeline
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Application Number
                    </label>
                    <input
                      type="text"
                      name="applicationNumber"
                      value={singleForm.applicationNumber}
                      onChange={handleSingleChange}
                      placeholder="e.g. US 16/987654"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Application Date
                    </label>
                    <input
                      type="date"
                      name="applicationDate"
                      value={singleForm.applicationDate}
                      onChange={handleSingleChange}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Filing Year
                    </label>
                    <input
                      type="number"
                      name="filingYear"
                      value={singleForm.filingYear}
                      onChange={handleSingleChange}
                      min={1800}
                      max={2050}
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Priority Numbers (comma separated)
                    </label>
                    <input
                      type="text"
                      name="priorityNumbers"
                      value={singleForm.priorityNumbers}
                      onChange={handleSingleChange}
                      placeholder="e.g. US 62/123456, US 62/234567"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Earliest Priority Date
                    </label>
                    <input
                      type="date"
                      name="priorityDate"
                      value={singleForm.priorityDate}
                      onChange={handleSingleChange}
                      className="input-field"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: People & Organizations */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-border)]">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    3. People &amp; Organizations
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Applicants (comma separated)
                    </label>
                    <input
                      type="text"
                      name="applicants"
                      value={singleForm.applicants}
                      onChange={handleSingleChange}
                      placeholder="e.g. Google LLC, Alphabet Inc."
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Inventors (comma separated)
                    </label>
                    <input
                      type="text"
                      name="inventors"
                      value={singleForm.inventors}
                      onChange={handleSingleChange}
                      placeholder="e.g. Jane Doe, John Smith"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Owners / Assignees
                    </label>
                    <input
                      type="text"
                      name="owners"
                      value={singleForm.owners}
                      onChange={handleSingleChange}
                      placeholder="e.g. Google LLC"
                      className="input-field"
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Classifications & Legal */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-border)]">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    4. Classifications &amp; Legal Status
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      IPC Classifications
                    </label>
                    <input
                      type="text"
                      name="ipcClassifications"
                      value={singleForm.ipcClassifications}
                      onChange={handleSingleChange}
                      placeholder="e.g. G06N 3/08, H04L 9/00"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      CPC Classifications
                    </label>
                    <input
                      type="text"
                      name="cpcClassifications"
                      value={singleForm.cpcClassifications}
                      onChange={handleSingleChange}
                      placeholder="e.g. Y02E 10/50, G06F 17/00"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      National Classifications
                    </label>
                    <input
                      type="text"
                      name="nationalClassifications"
                      value={singleForm.nationalClassifications}
                      onChange={handleSingleChange}
                      placeholder="National classification codes"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Legal Status
                    </label>
                    <select
                      name="legalStatus"
                      value={singleForm.legalStatus}
                      onChange={handleSingleChange}
                      className="input-field"
                    >
                      <option value="ACTIVE">ACTIVE</option>
                      <option value="PENDING">PENDING</option>
                      <option value="EXPIRED">EXPIRED</option>
                      <option value="REVOKED">REVOKED</option>
                      <option value="LAPSED">LAPSED</option>
                      <option value="DISCONTINUED">DISCONTINUED</option>
                      <option value="OTHER">OTHER</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 5: Citations & Family Metrics */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-border)]">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    5. Citations &amp; Patent Family
                  </h2>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Cited By Count
                    </label>
                    <input
                      type="number"
                      name="citedByPatentCount"
                      value={singleForm.citedByPatentCount}
                      onChange={handleSingleChange}
                      min={0}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Cites Count
                    </label>
                    <input
                      type="number"
                      name="citesPatentCount"
                      value={singleForm.citesPatentCount}
                      onChange={handleSingleChange}
                      min={0}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Simple Family Size
                    </label>
                    <input
                      type="number"
                      name="simpleFamilySize"
                      value={singleForm.simpleFamilySize}
                      onChange={handleSingleChange}
                      min={1}
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Extended Family Size
                    </label>
                    <input
                      type="number"
                      name="extendedFamilySize"
                      value={singleForm.extendedFamilySize}
                      onChange={handleSingleChange}
                      min={1}
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Simple Family ID
                    </label>
                    <input
                      type="text"
                      name="simpleFamilyId"
                      value={singleForm.simpleFamilyId}
                      onChange={handleSingleChange}
                      placeholder="e.g. SF-987654"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Extended Family ID
                    </label>
                    <input
                      type="text"
                      name="extendedFamilyId"
                      value={singleForm.extendedFamilyId}
                      onChange={handleSingleChange}
                      placeholder="e.g. EF-123456"
                      className="input-field"
                    />
                  </div>
                </div>
              </div>

              {/* Section 6: Additional Details & Links */}
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-[var(--color-border)]">
                  <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                  <h2 className="text-base font-bold text-[var(--color-text-primary)]">
                    6. Original Links &amp; Options
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Original Patent URL (Official IP Office or Lens)
                    </label>
                    <input
                      type="url"
                      name="originalPatentUrl"
                      value={singleForm.originalPatentUrl}
                      onChange={handleSingleChange}
                      placeholder="https://patents.google.com/patent/US..."
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                      Document Type
                    </label>
                    <input
                      type="text"
                      name="documentType"
                      value={singleForm.documentType}
                      onChange={handleSingleChange}
                      placeholder="Patent, Application, Design"
                      className="input-field"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center gap-6">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      name="fullTextAvailable"
                      checked={singleForm.fullTextAvailable}
                      onChange={handleSingleChange}
                      className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300"
                    />
                    <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                      Full-Text claims &amp; description indexed
                    </span>
                  </label>
                </div>
              </div>

              {/* Form Action Controls */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setSingleForm(initialSinglePatentState)}
                  className="px-5 py-2.5 text-xs font-semibold rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Reset Fields
                </button>
                <button
                  type="submit"
                  disabled={isSingleSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-600/20 transition-all disabled:opacity-50"
                >
                  {isSingleSubmitting ? 'Saving to Database...' : 'Save Patent Record'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* -------------------- TAB 2: BULK CSV IMPORT -------------------- */}
        {activeTab === 'bulk' && (
          <div className="space-y-6">
            {/* Drag & Drop Area */}
            {!validationResult && !importSummary && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  if (e.dataTransfer.files?.[0]) {
                    handleFileSelect(e.dataTransfer.files[0]);
                  }
                }}
                className={`border-2 border-dashed rounded-2xl p-10 text-center transition-all ${
                  isDragOver
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-blue-400'
                }`}
              >
                <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
                  <FileSpreadsheet size={32} />
                </div>
                <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                  Upload CSV Patent Dataset
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1.5 max-w-md mx-auto leading-relaxed">
                  Select or drag a comma-separated values file (.csv). PatentFind will validate
                  attributes against the 31 schema fields before committing to MongoDB.
                </p>

                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-600/20 cursor-pointer transition-all">
                    <UploadCloud size={16} />
                    <span>Choose CSV File</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files?.[0]) {
                          handleFileSelect(e.target.files[0]);
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="mt-6 text-[11px] text-[var(--color-text-secondary)] flex items-center justify-center gap-4">
                  <span>✓ Standard CSV headers auto-mapped</span>
                  <span>✓ Duplicate detection against DB</span>
                  <span>✓ Max 50MB per file</span>
                </div>
              </div>
            )}

            {/* Validation Loading */}
            {isValidating && (
              <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-12 text-center">
                <div className="inline-block animate-spin w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full mb-4"></div>
                <h4 className="text-base font-bold text-[var(--color-text-primary)]">
                  Validating CSV File...
                </h4>
                <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                  Parsing columns, matching aliases, and checking duplicates against MongoDB Atlas.
                </p>
              </div>
            )}

            {/* Validation Error Banner */}
            {validationError && (
              <div className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 flex items-start gap-3">
                <AlertCircle size={20} className="text-red-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-red-800 dark:text-red-300">
                    CSV Validation Failed
                  </p>
                  <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">{validationError}</p>
                </div>
                <button
                  onClick={resetBulkState}
                  className="text-xs font-semibold text-red-700 hover:text-red-900 underline"
                >
                  Try another file
                </button>
              </div>
            )}

            {/* Validation Results View */}
            {validationResult && !importSummary && (
              <div className="space-y-6">
                {/* Summary Metrics Bar */}
                <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
                    <div>
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet size={18} className="text-blue-600" />
                        <span className="font-bold text-sm text-[var(--color-text-primary)]">
                          {validationResult.filename}
                        </span>
                        <span className="text-[11px] text-[var(--color-text-secondary)]">
                          ({(validationResult.fileSize / 1024).toFixed(1)} KB)
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                        CSV parsed successfully with {validationResult.mappedColumns.length} recognized
                        schema attributes.
                      </p>
                    </div>

                    <button
                      onClick={resetBulkState}
                      className="self-start sm:self-auto text-xs font-semibold text-[var(--color-text-secondary)] hover:text-red-600 transition-colors"
                    >
                      Choose Different File
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-4">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[var(--color-border)]">
                      <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)]">
                        Total Rows
                      </span>
                      <p className="text-2xl font-extrabold text-[var(--color-text-primary)] mt-1">
                        {validationResult.totalRows.toLocaleString()}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                      <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400">
                        Valid Rows
                      </span>
                      <p className="text-2xl font-extrabold text-emerald-800 dark:text-emerald-300 mt-1">
                        {validationResult.validRows.toLocaleString()}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800">
                      <span className="text-[10px] uppercase font-bold text-red-700 dark:text-red-400">
                        Invalid Rows
                      </span>
                      <p className="text-2xl font-extrabold text-red-800 dark:text-red-300 mt-1">
                        {validationResult.invalidRows.toLocaleString()}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                      <span className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400">
                        Duplicates Found
                      </span>
                      <p className="text-2xl font-extrabold text-amber-800 dark:text-amber-300 mt-1">
                        {validationResult.duplicateRows.toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Date Interpretation Convention Control */}
                <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)]">
                        Date Interpretation Convention
                      </h4>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                        Applied when dates in the CSV are ambiguous (e.g. 04-05-2025 could represent 4 May or 5 April).
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="text-xs font-semibold text-[var(--color-text-primary)]">Format:</label>
                      <select
                        value={dateConvention}
                        onChange={(e) => handleDateConventionChange(e.target.value as 'DMY' | 'MDY')}
                        className="text-xs rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 font-medium text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                      >
                        <option value="DMY">DD/MM/YYYY (Day-Month-Year &bull; International / EPO / Indian)</option>
                        <option value="MDY">MM/DD/YYYY (Month-Day-Year &bull; US / USPTO)</option>
                      </select>
                    </div>
                  </div>
                  {validationResult.hasAmbiguousDates && (
                    <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                      <span>
                        <strong>Ambiguous Dates Detected:</strong> {validationResult.ambiguousDatesCount} date field(s) have both day and month &le; 12. They are currently interpreted using <strong>{dateConvention === 'DMY' ? 'DD/MM/YYYY (Day-Month-Year)' : 'MM/DD/YYYY (Month-Day-Year)'}</strong>. You can switch the dropdown above to change this convention.
                      </span>
                    </div>
                  )}
                </div>

                {/* Column Mapping Details */}
                <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)] mb-3">
                    Attribute Column Mapping ({validationResult.mappedColumns.length} Matched)
                  </h4>
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1">
                    {validationResult.mappedColumns.map((col) => (
                      <span
                        key={col.csvHeader}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800"
                        title={`CSV header "${col.csvHeader}" mapped to schema field "${col.schemaKey}"`}
                      >
                        <Check size={12} className="text-emerald-600" />
                        <span className="font-semibold">{col.csvHeader}</span>
                        <span className="text-slate-400">→</span>
                        <span>{col.label}</span>
                      </span>
                    ))}
                    {validationResult.unknownColumns.map((col) => (
                      <span
                        key={col}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700"
                        title={`CSV header "${col}" not recognized in patent schema`}
                      >
                        <span>{col}</span>
                        <span className="text-[10px] text-amber-600">(ignored)</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Row-Level Errors List (if any) */}
                {validationResult.errors && validationResult.errors.length > 0 && (
                  <div className="bg-[var(--color-surface)] rounded-2xl border border-red-200 dark:border-red-900/60 p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <AlertTriangle size={18} className="text-red-600" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-red-700 dark:text-red-400">
                        Row-Level Validation Errors ({validationResult.errors.length} detected)
                      </h4>
                    </div>

                    <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                      {validationResult.errors.map((err, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded-lg bg-red-50/60 dark:bg-red-950/20 border border-red-100 dark:border-red-900/40 text-xs flex items-start gap-3"
                        >
                          <span className="font-mono font-bold text-red-700 dark:text-red-300 shrink-0">
                            Row {err.row}
                          </span>
                          <div className="flex-1">
                            <span className="font-semibold text-[var(--color-text-primary)]">
                              {err.column}:
                            </span>{' '}
                            <span className="text-red-700 dark:text-red-300">{err.reason}</span>{' '}
                            <span className="text-[var(--color-text-secondary)] italic">
                              ({err.suggestion})
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Preview Table */}
                {validationResult.preview && validationResult.preview.length > 0 && (
                  <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-5 overflow-hidden">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary)] mb-3">
                      Data Sample Preview (First {validationResult.preview.length} Rows)
                    </h4>
                    <div className="overflow-x-auto max-h-72">
                      <table className="min-w-full divide-y divide-[var(--color-border)] text-xs text-left">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 font-semibold text-[var(--color-text-secondary)] sticky top-0">
                          <tr>
                            <th className="py-2.5 px-3">#</th>
                            <th className="py-2.5 px-3">Title</th>
                            <th className="py-2.5 px-3">Jurisdiction</th>
                            <th className="py-2.5 px-3">Pub Date / Year</th>
                            <th className="py-2.5 px-3">Applicants</th>
                            <th className="py-2.5 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {validationResult.preview.map((row: any, i: number) => (
                            <tr
                              key={i}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                            >
                              <td className="py-2 px-3 font-mono text-slate-400">{i + 1}</td>
                              <td className="py-2 px-3 font-semibold max-w-xs truncate" title={row.title}>
                                {row.title || <span className="text-red-500 italic">(missing)</span>}
                              </td>
                              <td className="py-2 px-3 font-mono">{row.jurisdiction || 'US'}</td>
                              <td className="py-2 px-3">
                                {row._dateAnalysis?.publicationDate ? (
                                  <div>
                                    <span className="font-mono font-medium text-[var(--color-text-primary)]">
                                      {row._dateAnalysis.publicationDate.normalized}
                                    </span>
                                    {row._dateAnalysis.publicationDate.original !== row._dateAnalysis.publicationDate.normalized && (
                                      <span className="block text-[10px] text-[var(--color-text-secondary)]">
                                        Orig: {row._dateAnalysis.publicationDate.original} ({row._dateAnalysis.publicationDate.interpretedFormat})
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  row.publicationDate || row.publicationYear || 'N/A'
                                )}
                              </td>
                              <td className="py-2 px-3 max-w-xs truncate">
                                {Array.isArray(row.applicants)
                                  ? row.applicants.join(', ')
                                  : row.applicants || 'N/A'}
                              </td>
                              <td className="py-2 px-3">
                                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  {row.legalStatus || 'ACTIVE'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Import Action & Commit Controls */}
                <div className="bg-[var(--color-surface)] rounded-2xl border border-[var(--color-border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    {validationResult.invalidRows > 0 ? (
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={permitPartial}
                          onChange={(e) => setPermitPartial(e.target.checked)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300"
                        />
                        <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                          Permit partial import (skip the {validationResult.invalidRows} invalid row(s)
                          and import {validationResult.validRows} valid patents)
                        </span>
                      </label>
                    ) : (
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 size={16} />
                        <span>All rows passed schema validation. Safe to import.</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={resetBulkState}
                      className="px-4 py-2 text-xs font-semibold rounded-xl border border-[var(--color-border)] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={
                        isImporting ||
                        validationResult.validRows === 0 ||
                        (!permitPartial && validationResult.invalidRows > 0)
                      }
                      onClick={handleImportCommit}
                      className="inline-flex items-center gap-2 px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-600/20 transition-all disabled:opacity-50"
                    >
                      <UploadCloud size={16} />
                      <span>
                        {isImporting
                          ? 'Importing into MongoDB...'
                          : `Import ${validationResult.validRows} Patent Records`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Post-Import Summary Dialog */}
            {importSummary && (
              <div className="bg-[var(--color-surface)] rounded-2xl border border-emerald-200 dark:border-emerald-800 p-8 text-center space-y-6">
                <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={36} />
                </div>

                <div>
                  <h3 className="text-xl font-bold text-[var(--color-text-primary)]">
                    Bulk Import Completed Successfully!
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                    Patent documents have been inserted into MongoDB Atlas and indexed for search.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-lg mx-auto">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[var(--color-border)]">
                    <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)]">
                      Patents Inserted
                    </span>
                    <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                      {importSummary.importedCount.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[var(--color-border)]">
                    <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)]">
                      Duplicates Skipped
                    </span>
                    <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                      {importSummary.duplicatesSkipped.toLocaleString()}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-[var(--color-border)]">
                    <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)]">
                      Total in Database
                    </span>
                    <p className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">
                      {importSummary.totalPatentsInDb.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
                  <button
                    onClick={resetBulkState}
                    className="px-5 py-2.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Upload Another CSV
                  </button>
                  <Link
                    to="/admin/patents"
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-md shadow-blue-600/20 transition-all"
                  >
                    <Search size={14} />
                    <span>View Patents in Catalog</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

export default UploadPatentsPage;
