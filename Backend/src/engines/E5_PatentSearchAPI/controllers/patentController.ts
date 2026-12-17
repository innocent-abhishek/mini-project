import { Request, Response, NextFunction } from 'express';
import { parse } from 'csv-parse/sync';
import { isDatabaseConnected, getDatabaseName, isValidId } from '../../E1_DataManagement/database/database';
import { Patent } from '../../E1_DataManagement/models/Patent';
import {
  patentInputSchema,
  PATENT_ATTRIBUTES_METADATA,
  PatentAttributeMeta,
} from '../validation/patentSchemas';
import {
  parseAndNormalizeDate,
  normalizePatentRecordDates,
  DateConvention,
} from '../../E3_QueryRetrieval/dateParser';
import { createAuditLog } from '../../../shared/utils/auditLog';
import { AuthenticatedRequest } from '../middleware/authenticate';
import {
  BooleanClauseSpec,
} from '../../E3_QueryRetrieval/booleanQueryParser';
import { OptimalSearchEngine, OptimalSearchOptions } from '../../E3_QueryRetrieval/searchService';
import { searchIndexService } from '../../E2_IndexingMapping/indexService';
import { workerPool } from '../../E4_MultiProcessCommunication/workerPool';
import { logger } from '../../../shared/utils/logger';
import { SearchBenchmark } from '../../E1_DataManagement/models/SearchBenchmark';
import { SearchIndexMeta } from '../../E1_DataManagement/models/SearchIndex';
import { spellingService } from '../../E3_QueryRetrieval/spellingService';
import { performance } from 'perf_hooks';

// Helper: Normalize CSV header to schema attribute key
function mapHeaderToKey(header: string): { meta: PatentAttributeMeta | null; schemaKey: string | null } {
  const normalized = header.toLowerCase().trim().replace(/[^a-z0-9]/g, '');
  for (const meta of PATENT_ATTRIBUTES_METADATA) {
    const keyNorm = meta.key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized === keyNorm) {
      return { meta, schemaKey: meta.key };
    }
    for (const alias of meta.aliases) {
      const aliasNorm = alias.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (normalized === aliasNorm) {
        return { meta, schemaKey: meta.key };
      }
    }
  }
  return { meta: null, schemaKey: null };
}

// Helper: Normalize MongoDB patent document so both standard camelCase and CSV-header keys are accessible
export function normalizePatentDoc(doc: any): any {
  if (!doc) return doc;

  // 1. Abstract extraction: prioritize whichever property contains non-empty text
  let rawAbstract = '';
  if (typeof doc.abstract === 'string' && doc.abstract.trim().length > 0) {
    rawAbstract = doc.abstract.trim();
  } else if (typeof doc.Abstract === 'string' && doc.Abstract.trim().length > 0) {
    rawAbstract = doc.Abstract.trim();
  } else if (typeof doc.ABSTRACT === 'string' && doc.ABSTRACT.trim().length > 0) {
    rawAbstract = doc.ABSTRACT.trim();
  }

  const rawTitle = (doc.title || doc.Title || 'Untitled Patent').trim();
  const rawDisplayKey = (doc.displayKey || doc['Display Key'] || '').trim();

  // 2. Jurisdiction cleansing: valid country/regional code (e.g. US, IN, EP, WO)
  let rawJurisdiction = '';
  const candJ = String(doc.jurisdiction || doc.Jurisdiction || '').trim();
  if (/^[A-Za-z]{2,4}$/.test(candJ)) {
    rawJurisdiction = candJ.toUpperCase();
  } else if (rawDisplayKey) {
    // If dirty row has citations in Jurisdiction, infer valid jurisdiction prefix from Display Key (e.g. "IN 201631013579 A" -> "IN")
    const match = rawDisplayKey.match(/^([A-Za-z]{2,4})\b/);
    if (match) {
      rawJurisdiction = match[1].toUpperCase();
    }
  }

  const rawKind = (doc.kind || doc.Kind || doc.kindCode || '').trim();
  const rawLensId = String(doc.lensId || doc['Lens ID'] || '').trim();
  const rawPubDate = doc.publicationDate || doc['Publication Date'] || '';
  const rawPubYear = doc.publicationYear ?? doc['Publication Year'] ?? undefined;
  const rawAppNum = doc.applicationNumber || doc['Application Number'] || '';
  const rawAppDate = doc.applicationDate || doc['Application Date'] || '';
  const rawEarliestPriorityDate = doc.earliestPriorityDate || doc['Earliest Priority Date'] || '';
  const rawLegalStatus = (doc.legalStatus || doc['Legal Status'] || 'ACTIVE').trim().toUpperCase();
  const rawDocType = doc.documentType || doc['Document Type'] || '';

  // 3. URL normalization: validate http(s) URL or derive from genuine Lens ID
  let rawUrl = String(doc.originalPatentUrl || doc.URL || doc.url || '').trim();
  rawUrl = rawUrl.replace(/^["'<]+|["'>]+$/g, '').trim();

  let validUrl: string | undefined = undefined;
  if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(rawUrl)) {
    validUrl = rawUrl;
  } else if (/^\d{3}-\d{3}-\d{3}-\d{3}-\d{3}[X\d]?$/i.test(rawLensId)) {
    // Verified Lens ID format (e.g. 109-745-163-811-852) -> canonical Lens source URL
    validUrl = `https://lens.org/${rawLensId}`;
  }

  const parseList = (val: any): string[] => {
    if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
    if (typeof val === 'string' && val.trim()) {
      return val.split(/[;;,|]+/).map((s) => s.trim()).filter(Boolean);
    }
    return [];
  };

  const priorityNumbers = parseList(doc.priorityNumbers || doc['Priority Numbers']);
  const applicants = parseList(doc.applicants || doc.Applicants);
  const inventors = parseList(doc.inventors || doc.Inventors);
  const cpcClassifications = parseList(doc.cpcClassifications || doc['CPC Classifications']);
  const ipcClassifications = parseList(doc.ipcrClassifications || doc.ipcClassifications || doc['IPCR Classifications']);

  const hasFullText = doc.fullTextAvailable !== undefined
    ? Boolean(doc.fullTextAvailable)
    : (doc.hasFullText !== undefined
      ? Boolean(doc.hasFullText)
      : (String(doc['Has Full Text']).toLowerCase() === 'yes' || doc['Has Full Text'] === true));

  return {
    ...doc,
    _id: doc._id,
    title: rawTitle,
    Title: rawTitle,
    abstract: rawAbstract,
    Abstract: rawAbstract,
    jurisdiction: rawJurisdiction,
    Jurisdiction: rawJurisdiction,
    displayKey: rawDisplayKey,
    'Display Key': rawDisplayKey,
    publicationNumber: rawDisplayKey,
    kind: rawKind,
    Kind: rawKind,
    kindCode: rawKind,
    lensId: rawLensId,
    'Lens ID': rawLensId,
    publicationDate: rawPubDate,
    'Publication Date': rawPubDate,
    publicationYear: typeof rawPubYear === 'number' ? rawPubYear : (rawPubYear ? Number(rawPubYear) : undefined),
    'Publication Year': typeof rawPubYear === 'number' ? rawPubYear : (rawPubYear ? Number(rawPubYear) : undefined),
    applicationNumber: String(rawAppNum || ''),
    'Application Number': String(rawAppNum || ''),
    applicationDate: rawAppDate,
    'Application Date': rawAppDate,
    earliestPriorityDate: rawEarliestPriorityDate,
    'Earliest Priority Date': rawEarliestPriorityDate,
    priorityNumbers,
    'Priority Numbers': priorityNumbers,
    applicants,
    Applicants: applicants,
    inventors,
    Inventors: inventors,
    cpcClassifications,
    'CPC Classifications': cpcClassifications,
    ipcClassifications,
    ipcrClassifications: ipcClassifications,
    'IPCR Classifications': ipcClassifications,
    legalStatus: rawLegalStatus,
    'Legal Status': rawLegalStatus,
    documentType: rawDocType,
    'Document Type': rawDocType,
    fullTextAvailable: hasFullText,
    hasFullText,
    'Has Full Text': hasFullText ? 'yes' : 'no',
    originalPatentUrl: validUrl || '',
    URL: validUrl || '',
    citedByPatentCount: doc.citedByPatentCount ?? doc['Cited by Patent Count'] ?? 0,
    citesPatentCount: doc.citesPatentCount ?? doc['Cites Patent Count'] ?? 0,
    simpleFamilySize: doc.simpleFamilySize ?? doc['Simple Family Size'] ?? 1,
    extendedFamilySize: doc.extendedFamilySize ?? doc['Extended Family Size'] ?? 1,
    sequenceCount: doc.sequenceCount ?? doc['Sequence Count'] ?? 0,
  };
}

// GET /api/admin/patents/stats
export const getPatentStats = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      totalPatents,
      recentlyAdded,
      hasFullTextCount,
      topJurisdictions,
      legalStatuses,
    } = await Patent.getStats();

    const isDbConnected = isDatabaseConnected();
    const dbName = getDatabaseName();

    res.json({
      success: true,
      data: {
        totalPatents,
        recentlyAdded,
        hasFullTextCount,
        fullTextCount: hasFullTextCount,
        dbStatus: {
          connected: isDbConnected,
          statusText: isDbConnected ? 'Connected' : 'Disconnected',
          state: isDbConnected ? 'Connected' : 'Disconnected',
          database: dbName,
          databaseName: dbName,
          modelsLoaded: 14,
        },
        topJurisdictions: topJurisdictions.map((j) => ({
          _id: j._id,
          jurisdiction: j._id,
          count: j.count,
        })),
        legalStatuses: legalStatuses.map((s) => ({
          _id: s._id,
          status: s._id,
          count: s.count,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/patents/metadata
export const getPatentMetadata = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    res.json({
      success: true,
      data: {
        attributes: PATENT_ATTRIBUTES_METADATA,
        totalAttributes: PATENT_ATTRIBUTES_METADATA.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/patents (Single Patent Upload)
export const createPatent = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const convention = (req.body?.dateConvention || 'DMY') as DateConvention;
    const { normalizedRecord, errors: dateErrors } = normalizePatentRecordDates(req.body, convention);
    if (dateErrors.length > 0) {
      res.status(400).json({
        success: false,
        message: `Date validation error: ${dateErrors[0].error}`,
        errors: dateErrors,
      });
      return;
    }
    const validatedData = patentInputSchema.parse(normalizedRecord);

    // Duplicate prevention strategy: check displayKey, lensId, or (jurisdiction + applicationNumber)
    const existing = await Patent.findDuplicate({
      displayKey: validatedData.displayKey,
      lensId: validatedData.lensId,
      jurisdiction: validatedData.jurisdiction,
      applicationNumber: validatedData.applicationNumber,
    });

    if (existing) {
      let conflictReason = 'A patent with matching identifiers already exists.';
      if (validatedData.displayKey && existing.displayKey === validatedData.displayKey) {
        conflictReason = `A patent with Display Key "${validatedData.displayKey}" already exists.`;
      } else if (validatedData.lensId && existing.lensId === validatedData.lensId) {
        conflictReason = `A patent with Lens ID "${validatedData.lensId}" already exists.`;
      } else if (
        validatedData.applicationNumber &&
        existing.applicationNumber === validatedData.applicationNumber
      ) {
        conflictReason = `A patent with Application Number "${validatedData.applicationNumber}" in jurisdiction "${validatedData.jurisdiction}" already exists.`;
      }

      res.status(409).json({
        success: false,
        message: conflictReason,
        existingId: existing._id,
      });
      return;
    }

    const patent = await Patent.create({
      ...validatedData,
      createdBy: req.user?.userId,
      isDeleted: false,
    });

    await createAuditLog('PATENT_CREATED', {
      actorId: req.user?.userId,
      targetId: patent._id,
      metadata: {
        title: patent.title,
        displayKey: patent.displayKey,
        jurisdiction: patent.jurisdiction,
      },
    });

    // Asynchronously update inverted index
    searchIndexService.indexSinglePatent(patent).catch(() => {
      // logged internally
    });

    const totalCount = await Patent.countDocuments({ isDeleted: false });

    res.status(201).json({
      success: true,
      message: 'Patent created successfully',
      data: patent,
      totalCount,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/patents/validate-csv
export const validateCsv = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ success: false, message: 'No CSV file was uploaded.' });
      return;
    }

    // Verify filename extension
    if (!file.originalname.toLowerCase().endsWith('.csv')) {
      res.status(400).json({
        success: false,
        message: 'Invalid file format. Only .csv files are supported. Please convert your file to CSV.',
      });
      return;
    }

    // Parse CSV buffer
    let rawRecords: any[];
    try {
      rawRecords = parse(file.buffer, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true,
        bom: true,
      });
    } catch (parseErr: any) {
      res.status(400).json({
        success: false,
        message: `Failed to parse CSV file: ${parseErr.message || 'Malformed CSV format'}`,
      });
      return;
    }

    if (!rawRecords || rawRecords.length === 0) {
      res.status(400).json({
        success: false,
        message: 'The uploaded CSV file is empty or contains no data rows.',
      });
      return;
    }

    // Inspect headers
    const sampleRow = rawRecords[0];
    const originalHeaders = Object.keys(sampleRow);

    const mappedColumns: Array<{ csvHeader: string; schemaKey: string; label: string }> = [];
    const unknownColumns: string[] = [];

    originalHeaders.forEach((h) => {
      const { meta, schemaKey } = mapHeaderToKey(h);
      if (schemaKey && meta) {
        mappedColumns.push({ csvHeader: h, schemaKey, label: meta.label });
      } else {
        unknownColumns.push(h);
      }
    });

    // Check if required 'title' column is present
    const hasTitle = mappedColumns.some((m) => m.schemaKey === 'title');
    const missingRequiredColumns: string[] = [];
    if (!hasTitle) {
      missingRequiredColumns.push('Title');
    }

    // Fetch existing keys for duplicate detection
    const existingPatents = await Patent.getExistingKeys();

    const existingDisplayKeys = new Set(
      existingPatents.map((p) => p.displayKey?.toLowerCase().trim()).filter(Boolean)
    );
    const existingLensIds = new Set(
      existingPatents.map((p) => p.lensId?.toLowerCase().trim()).filter(Boolean)
    );

    const errors: Array<{
      row: number;
      column: string;
      value: string;
      reason: string;
      suggestion: string;
    }> = [];

    const seenInFileDisplayKeys = new Set<string>();
    const seenInFileLensIds = new Set<string>();

    const dateConvention: DateConvention = (req.body?.dateConvention || req.query?.dateConvention || 'DMY') as DateConvention;
    let ambiguousDatesCount = 0;
    let duplicateCount = 0;
    const mappedRows: any[] = [];

    for (let i = 0; i < rawRecords.length; i++) {
      const rowNum = i + 2; // Row 1 is header
      const row = rawRecords[i];
      const parsedRecord: Record<string, any> = {};

      for (const col of mappedColumns) {
        parsedRecord[col.schemaKey] = row[col.csvHeader];
      }

      // Check required title
      if (!parsedRecord.title || String(parsedRecord.title).trim().length < 2) {
        errors.push({
          row: rowNum,
          column: 'Title',
          value: parsedRecord.title || '(empty)',
          reason: 'Patent Title is required and must be at least 2 characters.',
          suggestion: 'Ensure every row contains a valid invention title.',
        });
      }

      // Validate publication year
      if (parsedRecord.publicationYear !== undefined && parsedRecord.publicationYear !== '') {
        const yr = Number(parsedRecord.publicationYear);
        if (isNaN(yr) || yr < 1700 || yr > 2050) {
          errors.push({
            row: rowNum,
            column: 'Publication Year',
            value: String(parsedRecord.publicationYear),
            reason: 'Invalid publication year.',
            suggestion: 'Expected a 4-digit year between 1700 and 2050 (e.g. 2021).',
          });
        }
      }

      // Flexible Date Validation and Normalization
      const dateFieldsToCheck = [
        { key: 'publicationDate', label: 'Publication Date' },
        { key: 'applicationDate', label: 'Application Date' },
        { key: 'earliestPriorityDate', label: 'Earliest Priority Date' },
      ];

      const rowDateAnalysis: Record<string, any> = {};

      for (const df of dateFieldsToCheck) {
        const rawDate = parsedRecord[df.key];
        if (rawDate !== undefined && rawDate !== null && String(rawDate).trim() !== '') {
          const res = parseAndNormalizeDate(rawDate, dateConvention);
          if (!res.isValid) {
            errors.push({
              row: rowNum,
              column: df.label,
              value: String(rawDate),
              reason: res.error || 'Invalid date format or non-existent calendar date.',
              suggestion: res.suggestion || 'Use YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY or valid Excel date.',
            });
          } else {
            if (res.isAmbiguous) {
              ambiguousDatesCount++;
            }
            if (res.normalized) {
              parsedRecord[df.key] = res.normalized;
              rowDateAnalysis[df.key] = {
                original: String(rawDate),
                normalized: res.normalized,
                interpretedFormat: res.interpretedFormat,
                isAmbiguous: res.isAmbiguous,
              };
            }
          }
        }
      }

      // Check URL
      if (parsedRecord.originalPatentUrl && String(parsedRecord.originalPatentUrl).trim()) {
        try {
          const u = new URL(parsedRecord.originalPatentUrl);
          if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error();
        } catch {
          errors.push({
            row: rowNum,
            column: 'Original Patent URL',
            value: String(parsedRecord.originalPatentUrl),
            reason: 'Invalid web URL format.',
            suggestion: 'Must begin with http:// or https://.',
          });
        }
      }

      // Check duplicate within file
      let isDuplicate = false;
      const dKey = parsedRecord.displayKey ? String(parsedRecord.displayKey).toLowerCase().trim() : '';
      const lId = parsedRecord.lensId ? String(parsedRecord.lensId).toLowerCase().trim() : '';

      if (dKey && seenInFileDisplayKeys.has(dKey)) {
        errors.push({
          row: rowNum,
          column: 'Display Key',
          value: parsedRecord.displayKey,
          reason: 'Duplicate Display Key found within the uploaded CSV file.',
          suggestion: 'Remove duplicate patent records from the CSV file.',
        });
        isDuplicate = true;
      } else if (dKey) {
        seenInFileDisplayKeys.add(dKey);
      }

      if (lId && seenInFileLensIds.has(lId)) {
        errors.push({
          row: rowNum,
          column: 'Lens ID',
          value: parsedRecord.lensId,
          reason: 'Duplicate Lens ID found within the uploaded CSV file.',
          suggestion: 'Remove duplicate patent records from the CSV file.',
        });
        isDuplicate = true;
      } else if (lId) {
        seenInFileLensIds.add(lId);
      }

      // Check duplicate against existing DB
      if (dKey && existingDisplayKeys.has(dKey)) {
        errors.push({
          row: rowNum,
          column: 'Display Key',
          value: parsedRecord.displayKey,
          reason: 'Patent with this Display Key already exists in the PatentFind database.',
          suggestion: 'Skip or remove this already-imported record.',
        });
        isDuplicate = true;
      }

      if (lId && existingLensIds.has(lId)) {
        errors.push({
          row: rowNum,
          column: 'Lens ID',
          value: parsedRecord.lensId,
          reason: 'Patent with this Lens ID already exists in the PatentFind database.',
          suggestion: 'Skip or remove this already-imported record.',
        });
        isDuplicate = true;
      }

      if (isDuplicate) duplicateCount++;

      // Sanitize arrays and types for preview
      const sanitized = patentInputSchema.safeParse(parsedRecord);
      const rowItem = sanitized.success ? { ...sanitized.data } : { ...parsedRecord };
      mappedRows.push({
        ...rowItem,
        _dateAnalysis: rowDateAnalysis,
      });
    }

    const invalidRowsCount = new Set(errors.map((e) => e.row)).size;
    const validRowsCount = rawRecords.length - invalidRowsCount;

    res.json({
      success: true,
      data: {
        filename: file.originalname,
        fileSize: file.size,
        totalRows: rawRecords.length,
        validRows: validRowsCount,
        invalidRows: invalidRowsCount,
        duplicateRows: duplicateCount,
        dateConvention,
        ambiguousDatesCount,
        hasAmbiguousDates: ambiguousDatesCount > 0,
        mappedColumns,
        unknownColumns,
        missingRequiredColumns,
        errors,
        canImport: invalidRowsCount === 0 && missingRequiredColumns.length === 0,
        preview: mappedRows.slice(0, 15),
        allRows: mappedRows,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/admin/patents/import-csv
export const importCsv = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    let rowsToImport = req.body?.rows;
    if (typeof rowsToImport === 'string') {
      try {
        rowsToImport = JSON.parse(rowsToImport);
      } catch {
        // keep as is
      }
    }

    // If no JSON rows provided, check if a file was uploaded
    if ((!rowsToImport || !Array.isArray(rowsToImport) || rowsToImport.length === 0) && req.file) {
      let rawRecords: any[] = [];
      try {
        rawRecords = parse(req.file.buffer, {
          columns: true,
          skip_empty_lines: true,
          trim: true,
          relax_column_count: true,
          bom: true,
        });
      } catch (parseErr: any) {
        res.status(400).json({
          success: false,
          message: `Failed to parse CSV file: ${parseErr.message || 'Malformed CSV format'}`,
        });
        return;
      }

      if (rawRecords.length > 0) {
        const sampleRow = rawRecords[0];
        const originalHeaders = Object.keys(sampleRow);
        const mappedColumns: Array<{ csvHeader: string; schemaKey: string }> = [];

        originalHeaders.forEach((h) => {
          const { meta, schemaKey } = mapHeaderToKey(h);
          if (schemaKey && meta) {
            mappedColumns.push({ csvHeader: h, schemaKey });
          }
        });

        rowsToImport = rawRecords.map((r: any) => {
          const parsedRecord: Record<string, any> = {};
          for (const col of mappedColumns) {
            parsedRecord[col.schemaKey] = r[col.csvHeader];
          }
          return parsedRecord;
        });
      }
    }

    const permitPartial = req.body?.permitPartial === true || req.body?.permitPartial === 'true';

    if (!Array.isArray(rowsToImport) || rowsToImport.length === 0) {
      res.status(400).json({ success: false, message: 'No patent records supplied for import.' });
      return;
    }

    const validDocsToInsert: any[] = [];
    const rejected: any[] = [];
    let duplicateSkippedCount = 0;

    // Fetch existing keys to prevent any race condition duplicates
    const existingPatents = await Patent.getExistingKeys();

    const existingDisplayKeys = new Set(
      existingPatents.map((p) => p.displayKey?.toLowerCase().trim()).filter(Boolean)
    );
    const existingLensIds = new Set(
      existingPatents.map((p) => p.lensId?.toLowerCase().trim()).filter(Boolean)
    );

    const dateConvention: DateConvention = (req.body?.dateConvention || req.query?.dateConvention || 'DMY') as DateConvention;

    for (let i = 0; i < rowsToImport.length; i++) {
      const row = rowsToImport[i];
      
      // Normalize dates using the explicit date convention
      const { normalizedRecord, errors: rowDateErrors } = normalizePatentRecordDates(row, dateConvention);
      if (rowDateErrors.length > 0) {
        rejected.push({
          row: i + 1,
          errors: rowDateErrors.map((e) => ({
            path: [e.field],
            message: e.error,
          })),
        });
        continue;
      }

      const parsed = patentInputSchema.safeParse(normalizedRecord);

      if (!parsed.success) {
        rejected.push({ row: i + 1, errors: parsed.error.errors });
        continue;
      }

      const doc = parsed.data;
      const dKey = doc.displayKey ? doc.displayKey.toLowerCase().trim() : '';
      const lId = doc.lensId ? doc.lensId.toLowerCase().trim() : '';

      if ((dKey && existingDisplayKeys.has(dKey)) || (lId && existingLensIds.has(lId))) {
        duplicateSkippedCount++;
        continue;
      }

      if (dKey) existingDisplayKeys.add(dKey);
      if (lId) existingLensIds.add(lId);

      validDocsToInsert.push({
        ...doc,
        createdBy: req.user?.userId,
        isDeleted: false,
      });
    }

    // Default policy: if partial is not allowed and any row failed validation, abort
    if (!permitPartial && rejected.length > 0) {
      res.status(400).json({
        success: false,
        message: `Import blocked: ${rejected.length} rows failed validation. Correct the CSV or explicitly choose partial import.`,
        rejectedCount: rejected.length,
        rejectedDetails: rejected.slice(0, 20),
      });
      return;
    }

    if (validDocsToInsert.length === 0) {
      res.status(400).json({
        success: false,
        message: 'No new unique records could be imported (all duplicates or invalid).',
        duplicateSkippedCount,
      });
      return;
    }

    // Chunked batch insertion (500 per batch) to avoid memory or query spikes
    const BATCH_SIZE = 500;
    let insertedCount = 0;

    for (let i = 0; i < validDocsToInsert.length; i += BATCH_SIZE) {
      const chunk = validDocsToInsert.slice(i, i + BATCH_SIZE);
      insertedCount += await Patent.insertMany(chunk);
    }

    await createAuditLog('PATENT_BULK_IMPORT', {
      actorId: req.user?.userId,
      metadata: {
        importedCount: insertedCount,
        duplicatesSkipped: duplicateSkippedCount,
        rejectedCount: rejected.length,
      },
    });

    const totalPatentsNow = await Patent.countDocuments();

    res.status(201).json({
      success: true,
      message: `Successfully imported ${insertedCount} patent records.`,
      data: {
        importedCount: insertedCount,
        duplicatesSkipped: duplicateSkippedCount,
        rejectedCount: rejected.length,
        importTimestamp: new Date().toISOString(),
        status: 'SUCCESS',
        totalPatentsInDb: totalPatentsNow,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/patents (Search, Filter, Paginate)
export const listPatents = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const searchStartTime = performance.now();
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;

    const rawSearch = String(req.query.q || req.query.search || '').trim();
    const search = rawSearch.replace(/\+/g, ' ').trim();

    let booleanClauses: BooleanClauseSpec[] | undefined;
    const rawBoolClauses = req.query.booleanClauses as string | undefined;
    if (rawBoolClauses) {
      try {
        const parsed = JSON.parse(rawBoolClauses);
        if (Array.isArray(parsed) && parsed.length > 0) {
          booleanClauses = parsed;
        }
      } catch {
        // Silently ignore malformed clause JSON
      }
    }

    const fullTextParam = req.query.fullText !== undefined ? req.query.fullText : req.query.hasFullText;
    const sortParam = (req.query.sort as string) || (req.query.sortBy as string);

    const { patents: rawPatents, total } = await Patent.searchAndPaginate(
      {
        search: search || undefined,
        booleanClauses,
        jurisdiction: req.query.jurisdiction as string | undefined,
        publicationYear: req.query.publicationYear ? Number(req.query.publicationYear) : undefined,
        minYear: req.query.minYear ? Number(req.query.minYear) : undefined,
        maxYear: req.query.maxYear ? Number(req.query.maxYear) : undefined,
        applicant: req.query.applicant as string | undefined,
        assignee: (req.query.assignee || req.query.owner) as string | undefined,
        inventor: req.query.inventor as string | undefined,
        cpc: req.query.cpc as string | undefined,
        ipcr: req.query.ipcr as string | undefined,
        legalStatus: req.query.legalStatus as string | undefined,
        documentType: req.query.documentType as string | undefined,
        fullText: fullTextParam as string | undefined,
        applicationNumber: req.query.applicationNumber as string | undefined,
        fromDate: req.query.fromDate as string | undefined,
        toDate: req.query.toDate as string | undefined,
        applicationFromDate: req.query.applicationFromDate as string | undefined,
        applicationToDate: req.query.applicationToDate as string | undefined,
        title: req.query.title as string | undefined,
        abstract: req.query.abstract as string | undefined,
        publicationNumber: req.query.publicationNumber as string | undefined,
        priorityNumber: req.query.priorityNumber as string | undefined,
      },
      sortParam,
      req.query.sortOrder as string | undefined,
      skip,
      limit
    );

    const patents = rawPatents.map(normalizePatentDoc);
    const totalPages = Math.ceil(total / limit) || 1;
    const searchExecutionTimeMs = Math.round((performance.now() - searchStartTime) * 100) / 100;

    res.json({
      success: true,
      searchExecutionTimeMs,
      data: {
        patents,
        total,
        page,
        limit,
        pages: totalPages,
        searchExecutionTimeMs,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/patents/multiprocess or /api/admin/patents/multiprocess (Child Process + IPC Search)
export const multiProcessSearchPatents = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const searchStartTime = performance.now();
    let query = String(req.query.q || req.query.search || '').trim();

    // If visual builder clauses are present and query is empty, construct query from clauses
    if (!query && req.query.booleanClauses) {
      try {
        const clauses: BooleanClauseSpec[] = JSON.parse(req.query.booleanClauses as string);
        if (Array.isArray(clauses) && clauses.length > 0) {
          const validClauses = clauses.filter((c) => c.term && c.term.trim());
          if (validClauses.length > 0) {
            query = validClauses[0].term.trim();
            for (let i = 1; i < validClauses.length; i++) {
              query += ` ${validClauses[i].operator} ${validClauses[i].term.trim()}`;
            }
          }
        }
      } catch {
        // ignore JSON parse error
      }
    }

    const searchOptions: OptimalSearchOptions = {
      query,
      page: req.query.page ? parseInt(req.query.page as string) : 1,
      limit: req.query.limit ? parseInt(req.query.limit as string) : 20,
      sort: (req.query.sort || req.query.sortBy) as string,
      jurisdiction: req.query.jurisdiction as string,
      publicationYear: req.query.publicationYear ? Number(req.query.publicationYear) : undefined,
      minYear: req.query.minYear ? Number(req.query.minYear) : undefined,
      maxYear: req.query.maxYear ? Number(req.query.maxYear) : undefined,
      applicant: (req.query.applicant || req.query.assignee || req.query.owner) as string,
      inventor: req.query.inventor as string,
      cpc: req.query.cpc as string,
      ipcr: req.query.ipcr as string,
      legalStatus: req.query.legalStatus as string,
      documentType: req.query.documentType as string,
      fullText: req.query.fullText !== undefined ? (req.query.fullText as string) : (req.query.hasFullText as string),
      fromDate: req.query.fromDate as string,
      toDate: req.query.toDate as string,
      applicationFromDate: req.query.applicationFromDate as string,
      applicationToDate: req.query.applicationToDate as string,
      applicationNumber: req.query.applicationNumber as string,
      publicationNumber: req.query.publicationNumber as string,
      priorityNumber: req.query.priorityNumber as string,
      assignee: req.query.assignee as string,
    };

    const poolStats = workerPool.getStats();

    // Try multi-process execution via worker pool if available and not explicitly bypassed
    if (poolStats.isInitialized && poolStats.readyWorkers > 0 && req.query.inProcess !== 'true') {
      try {
        const poolResponse = await workerPool.search(searchOptions);
        if (poolResponse.success && poolResponse.data) {
          const { patentIds, scores, matchedTerms, total, positiveTerms, metrics } = poolResponse.data;
          const page = searchOptions.page || 1;
          const limit = searchOptions.limit || 20;
          const totalPages = Math.ceil(total / limit) || 1;

          // Hydrate full documents from PostgreSQL using ranked patent IDs
          const docFetchStart = Date.now();
          const fetchedDocs = await Patent.findByIds(patentIds);

          const docsById = new Map<string, any>();
          for (const d of fetchedDocs) {
            docsById.set(String(d._id), d);
          }

          const patents = patentIds
            .map((id) => {
              const raw = docsById.get(id);
              if (!raw) return null;
              const normalized = normalizePatentDoc(raw);
              return {
                ...normalized,
                score: scores[id] ?? 0,
                matchedTerms: matchedTerms[id] ?? [],
              };
            })
            .filter(Boolean);

          const docFetchTimeMs = Date.now() - docFetchStart;
          const totalTimeMs = metrics.totalTimeMs + docFetchTimeMs;
          const searchExecutionTimeMs = Math.round((performance.now() - searchStartTime) * 100) / 100;

          res.json({
            success: true,
            searchExecutionTimeMs,
            data: {
              patents,
              total,
              page,
              limit,
              pages: totalPages,
              positiveTerms,
              searchExecutionTimeMs,
              metrics: {
                ...metrics,
                docFetchTimeMs,
                totalTimeMs,
                searchExecutionTimeMs,
                searchEngine: 'MULTIPROCESS',
              },
            },
            pagination: {
              page,
              limit,
              total,
              totalPages,
            },
          });
          return;
        } else {
          logger.warn(
            `[MultiProcessSearch] Worker search failed: ${poolResponse.error}. Falling back to in-process search.`
          );
        }
      } catch (poolErr: any) {
        logger.warn(
          `[MultiProcessSearch] Worker pool error: ${poolErr.message}. Falling back to in-process search.`
        );
      }
    } else if (req.query.inProcess !== 'true') {
      logger.warn('[MultiProcessSearch] Worker pool not ready. Falling back to in-process search.');
    }

    // Fallback: in-process OptimalSearchEngine
    const fallbackResult = await OptimalSearchEngine.search(searchOptions);
    const searchExecutionTimeMs = Math.round((performance.now() - searchStartTime) * 100) / 100;

    if (!fallbackResult.success) {
      res.status(400).json(fallbackResult);
      return;
    }

    res.json({
      success: true,
      searchExecutionTimeMs,
      data: {
        ...fallbackResult.data,
        searchExecutionTimeMs,
        metrics: fallbackResult.data?.metrics
          ? {
              ...fallbackResult.data.metrics,
              searchExecutionTimeMs,
            }
          : undefined,
      },
      pagination: {
        page: fallbackResult.data?.page || 1,
        limit: fallbackResult.data?.limit || 20,
        total: fallbackResult.data?.total || 0,
        totalPages: fallbackResult.data?.pages || 1,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/patents/optimal or /api/admin/patents/optimal (Inverted Index + TF-IDF Search)
export const optimalSearchPatents = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  return multiProcessSearchPatents(req, res, next);
};

// GET /api/patents/public/search-performance or /api/public/search-performance (Public, Unauthenticated)
export const getPublicSearchPerformance = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const benchmark = await SearchBenchmark.findOne({ isLatest: true }).lean();

    if (!benchmark) {
      res.json({
        success: true,
        data: {
          benchmarked: false,
          message: 'Performance benchmarking has not yet been completed.',
        },
      });
      return;
    }

    // Read live worker pool stats and index meta to augment with current live status
    const poolStats = workerPool.getStats();
    const indexMeta = await SearchIndexMeta.findOne({ buildStatus: 'READY' }).lean();

    res.json({
      success: true,
      data: {
        benchmarked: true,
        timestamp: benchmark.timestamp,
        dataset: {
          ...benchmark.dataset,
          documentCount: indexMeta?.documentCount || benchmark.dataset.documentCount,
          totalTerms: indexMeta?.totalTerms || benchmark.dataset.totalTerms,
          indexingDurationMs: indexMeta?.lastBuildDurationMs || benchmark.dataset.indexingDurationMs,
          buildStatus: indexMeta?.buildStatus || 'READY',
        },
        comparison: benchmark.comparison,
        concurrency: benchmark.concurrency,
        queries: benchmark.queries,
        workerTelemetry: {
          totalWorkers: poolStats.totalWorkers || benchmark.workerTelemetry.totalWorkers,
          readyWorkers: poolStats.readyWorkers || benchmark.workerTelemetry.readyWorkers,
          isInitialized: poolStats.isInitialized,
          averageResponseTimeMs: poolStats.averageResponseTimeMs || benchmark.workerTelemetry.averageResponseTimeMs,
          totalRequestsHandled: poolStats.totalRequestsHandled || benchmark.workerTelemetry.totalRequestsHandled,
          totalWorkerRestarts: poolStats.totalWorkerRestarts || benchmark.workerTelemetry.totalWorkerRestarts,
          errorRatePct: benchmark.workerTelemetry.errorRatePct,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/patents/spellcheck or /api/admin/patents/spellcheck
export const spellCheckPatents = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const query = String(req.query.q || req.query.query || '').trim();
    if (!query) {
      res.json({
        success: true,
        data: {
          hasCorrection: false,
          originalQuery: '',
          correctedQuery: '',
          corrections: [],
        },
      });
      return;
    }

    const result = spellingService.checkQuery(query);
    res.json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/admin/patents/filter-options
export const getFilterOptions = async (
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { jurisdictions, years, legalStatuses, documentTypes } = await Patent.getFilterOptions();

    res.json({
      success: true,
      data: {
        jurisdictions,
        years,
        legalStatuses,
        documentTypes,
      },
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/patents/:id
export const getPatentById = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = req.params.id as string;
    if (!id || !isValidId(id)) {
      res.status(400).json({ success: false, message: 'Invalid patent ID format' });
      return;
    }

    const patent = await Patent.findById(id);
    if (!patent) {
      res.status(404).json({ success: false, message: 'Patent record not found' });
      return;
    }

    const normalized = normalizePatentDoc(patent);

    res.json({
      success: true,
      data: normalized,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/admin/patents/:id
export const deletePatent = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = req.params.id as string;
    if (!id || !isValidId(id)) {
      res.status(400).json({ success: false, message: 'Invalid patent ID format' });
      return;
    }

    const patent = await Patent.softDelete(id, req.user?.userId);
    if (!patent) {
      res.status(404).json({ success: false, message: 'Patent record not found' });
      return;
    }

    const patentTitle = patent.title || (patent as any).Title || 'Patent';
    const displayKey = patent.displayKey || (patent as any)['Display Key'] || '';
    const lensId = patent.lensId || (patent as any)['Lens ID'] || '';

    await createAuditLog('PATENT_DELETED', {
      actorId: req.user?.userId,
      targetId: patent._id,
      metadata: {
        title: patentTitle,
        displayKey,
        lensId,
      },
    });

    // Asynchronously remove from inverted index
    searchIndexService.removePatentFromIndex(id).catch(() => {
      // logged internally
    });

    const remainingCount = await Patent.countDocuments();

    res.json({
      success: true,
      message: `Patent "${patentTitle}" was successfully deleted from active database.`,
      data: {
        id: patent._id,
        remainingCount,
      },
    });
  } catch (error) {
    next(error);
  }
};
