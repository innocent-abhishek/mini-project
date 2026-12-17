import { PoolClient } from 'pg';
import { generateObjectIdHex, isValidId, query, withTransaction } from '../database/database';
import {
  BooleanClauseSpec,
  buildSqlFromClauses,
  parseBooleanQuerySql,
} from '../../E3_QueryRetrieval/booleanQueryParser';

export interface IPatent {
  _id: string;
  id: string;
  jurisdiction: string;
  kind?: string;
  displayKey?: string;
  lensId?: string;
  publicationDate?: Date | string;
  publicationYear?: number;
  title: string;
  abstract?: string;
  documentType?: string;
  hasFullText: boolean;

  applicationNumber?: string;
  applicationDate?: Date | string;
  priorityNumbers: string[];
  earliestPriorityDate?: Date | string;

  applicants: string[];
  inventors: string[];

  cpcClassifications: string[];
  ipcrClassifications: string[];

  citesPatentCount?: number;
  citedByPatentCount?: number;
  nplCitationCount?: number;
  nplResolvedCitationCount?: number;

  simpleFamilySize?: number;
  simpleFamilyMembers: string[];
  simpleFamilyMemberJurisdictions: string[];
  extendedFamilySize?: number;
  extendedFamilyMembers: string[];
  extendedFamilyMemberJurisdictions: string[];

  sequenceCount?: number;
  legalStatus?: string;
  originalPatentUrl?: string;

  createdBy?: string;
  isDeleted: boolean;
  deletedAt?: Date;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
  [key: string]: any;
}

export interface PatentFilterParams {
  candidateIds?: string[];
  search?: string;
  booleanClauses?: BooleanClauseSpec[];
  jurisdiction?: string;
  publicationYear?: number;
  minYear?: number;
  maxYear?: number;
  applicant?: string;
  inventor?: string;
  cpc?: string;
  ipcr?: string;
  legalStatus?: string;
  documentType?: string;
  fullText?: string | boolean;
  fromDate?: string;
  toDate?: string;
  applicationFromDate?: string;
  applicationToDate?: string;
  applicationNumber?: string;
  publicationNumber?: string;
  priorityNumber?: string;
  assignee?: string;
  title?: string;
  abstract?: string;
}

const PATENT_SELECT_SQL = `
  SELECT
    pm.id,
    pm.title,
    pm.abstract,
    pm.raw_extra,
    pm.created_by,
    pm.is_deleted,
    pm.deleted_at,
    pm.deleted_by,
    pm.created_at,
    pm.updated_at,
    pd.jurisdiction,
    pd.kind,
    pd.display_key,
    pd.lens_id,
    pd.publication_date,
    pd.publication_date_raw,
    pd.publication_year,
    ad.application_number,
    ad.application_date,
    ad.application_date_raw,
    ad.earliest_priority_date,
    ad.earliest_priority_date_raw,
    dd.document_type,
    dd.has_full_text,
    dd.original_patent_url,
    ls.status AS legal_status,
    cd.cites_patent_count,
    cd.cited_by_patent_count,
    cd.npl_citation_count,
    cd.npl_resolved_citation_count,
    sd.sequence_count,
    fd.simple_family_size,
    fd.extended_family_size,
    fd.simple_family_jurisdictions,
    fd.extended_family_jurisdictions,
    COALESCE((
      SELECT ARRAY_AGG(a.name ORDER BY pa.position)
      FROM patent_applicant pa
      JOIN applicant a ON a.id = pa.applicant_id
      WHERE pa.patent_id = pm.id
    ), '{}') AS applicants,
    COALESCE((
      SELECT ARRAY_AGG(i.name ORDER BY pi.position)
      FROM patent_inventor pi
      JOIN inventor i ON i.id = pi.inventor_id
      WHERE pi.patent_id = pm.id
    ), '{}') AS inventors,
    COALESCE((
      SELECT ARRAY_AGG(pr.priority_number ORDER BY pp.position)
      FROM patent_priority pp
      JOIN priority_details pr ON pr.id = pp.priority_id
      WHERE pp.patent_id = pm.id
    ), '{}') AS priority_numbers,
    COALESCE((
      SELECT ARRAY_AGG(c.code ORDER BY pc.position)
      FROM patent_classification pc
      JOIN classification c ON c.id = pc.classification_id
      WHERE pc.patent_id = pm.id AND c.scheme = 'CPC'
    ), '{}') AS cpc_classifications,
    COALESCE((
      SELECT ARRAY_AGG(c.code ORDER BY pc.position)
      FROM patent_classification pc
      JOIN classification c ON c.id = pc.classification_id
      WHERE pc.patent_id = pm.id AND c.scheme = 'IPCR'
    ), '{}') AS ipcr_classifications,
    COALESCE((
      SELECT ARRAY_AGG(fm.member_key ORDER BY fm.position)
      FROM family_member fm
      WHERE fm.patent_id = pm.id AND fm.family_type = 'SIMPLE'
    ), '{}') AS simple_family_members,
    COALESCE((
      SELECT ARRAY_AGG(fm.member_key ORDER BY fm.position)
      FROM family_member fm
      WHERE fm.patent_id = pm.id AND fm.family_type = 'EXTENDED'
    ), '{}') AS extended_family_members
  FROM patent_master pm
  LEFT JOIN publication_details pd ON pd.patent_id = pm.id
  LEFT JOIN application_details ad ON ad.patent_id = pm.id
  LEFT JOIN document_details dd ON dd.patent_id = pm.id
  LEFT JOIN legal_status ls ON ls.patent_id = pm.id
  LEFT JOIN citation_details cd ON cd.patent_id = pm.id
  LEFT JOIN sequence_details sd ON sd.patent_id = pm.id
  LEFT JOIN family_details fd ON fd.patent_id = pm.id
`;

function hydratePatentRow(row: any): IPatent {
  const pubDate = row.publication_date
    ? new Date(row.publication_date)
    : row.publication_date_raw || undefined;
  const appDate = row.application_date
    ? new Date(row.application_date)
    : row.application_date_raw || undefined;
  const earliestPrioDate = row.earliest_priority_date
    ? new Date(row.earliest_priority_date)
    : row.earliest_priority_date_raw || undefined;

  const isMissingTitle = row.raw_extra?.__missingTitle === true;

  return {
    _id: row.id,
    id: row.id,
    jurisdiction: row.jurisdiction ?? '',
    kind: row.kind ?? undefined,
    displayKey: row.display_key ?? undefined,
    lensId: row.lens_id ?? undefined,
    publicationDate: pubDate,
    publicationYear: row.publication_year ?? undefined,
    title: isMissingTitle && !row.title ? '' : row.title,
    abstract: row.abstract ?? undefined,
    documentType: row.document_type ?? undefined,
    hasFullText: Boolean(row.has_full_text),

    applicationNumber: row.application_number ?? undefined,
    applicationDate: appDate,
    priorityNumbers: row.priority_numbers || [],
    earliestPriorityDate: earliestPrioDate,

    applicants: row.applicants || [],
    inventors: row.inventors || [],

    cpcClassifications: row.cpc_classifications || [],
    ipcrClassifications: row.ipcr_classifications || [],

    citesPatentCount: row.cites_patent_count ?? 0,
    citedByPatentCount: row.cited_by_patent_count ?? 0,
    nplCitationCount: row.npl_citation_count ?? 0,
    nplResolvedCitationCount: row.npl_resolved_citation_count ?? 0,

    simpleFamilySize: row.simple_family_size ?? 0,
    simpleFamilyMembers: row.simple_family_members || [],
    simpleFamilyMemberJurisdictions: row.simple_family_jurisdictions || [],
    extendedFamilySize: row.extended_family_size ?? 0,
    extendedFamilyMembers: row.extended_family_members || [],
    extendedFamilyMemberJurisdictions: row.extended_family_jurisdictions || [],

    sequenceCount: row.sequence_count ?? 0,
    legalStatus: row.legal_status ?? undefined,
    originalPatentUrl: row.original_patent_url ?? undefined,

    createdBy: row.created_by ?? undefined,
    isDeleted: Boolean(row.is_deleted),
    deletedAt: row.deleted_at ? new Date(row.deleted_at) : undefined,
    deletedBy: row.deleted_by ?? undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

function escapeLike(val: string): string {
  return `%${val.replace(/[\\%_]/g, '\\$&')}%`;
}

function uniqueOrdered(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const s = String(item).trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

function toIsoDate(val: unknown): { date: string | null; raw: string | null } {
  if (val === null || val === undefined || val === '') return { date: null, raw: null };
  if (val instanceof Date) {
    return isNaN(val.getTime())
      ? { date: null, raw: null }
      : { date: val.toISOString().slice(0, 10), raw: val.toISOString() };
  }
  const s = String(val).trim();
  if (!s) return { date: null, raw: null };
  const parsed = new Date(s);
  return isNaN(parsed.getTime())
    ? { date: null, raw: s }
    : { date: parsed.toISOString().slice(0, 10), raw: s };
}

async function insertPatentInsideTx(client: PoolClient, data: Record<string, any>): Promise<string> {
  const id = data._id ? String(data._id) : generateObjectIdHex();
  const title = String(data.title || '').trim();
  const abstractVal = data.abstract ? String(data.abstract).trim() : null;

  await client.query(
    `INSERT INTO patent_master (id, title, abstract, created_by, is_deleted)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, title, abstractVal, data.createdBy ? String(data.createdBy) : null, Boolean(data.isDeleted)]
  );

  const pubDate = toIsoDate(data.publicationDate);
  await client.query(
    `INSERT INTO publication_details (
      patent_id, jurisdiction, kind, display_key, lens_id, publication_date, publication_date_raw, publication_year
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      id,
      data.jurisdiction?.trim() || null,
      data.kind?.trim() || null,
      data.displayKey?.trim() || null,
      data.lensId?.trim() || null,
      pubDate.date,
      pubDate.raw,
      data.publicationYear !== undefined && data.publicationYear !== ''
        ? Number(data.publicationYear)
        : null,
    ]
  );

  const appDate = toIsoDate(data.applicationDate);
  const earliestPrioDate = toIsoDate(data.earliestPriorityDate);
  await client.query(
    `INSERT INTO application_details (
      patent_id, application_number, application_date, application_date_raw, earliest_priority_date, earliest_priority_date_raw
    ) VALUES ($1,$2,$3,$4,$5,$6)`,
    [
      id,
      data.applicationNumber?.trim() || null,
      appDate.date,
      appDate.raw,
      earliestPrioDate.date,
      earliestPrioDate.raw,
    ]
  );

  await client.query(
    `INSERT INTO document_details (patent_id, document_type, has_full_text, original_patent_url)
     VALUES ($1,$2,$3,$4)`,
    [
      id,
      data.documentType?.trim() || null,
      Boolean(data.hasFullText),
      data.originalPatentUrl?.trim() || null,
    ]
  );

  await client.query(
    `INSERT INTO legal_status (patent_id, status) VALUES ($1,$2)`,
    [id, data.legalStatus?.trim() || null]
  );

  await client.query(
    `INSERT INTO citation_details (
      patent_id, cites_patent_count, cited_by_patent_count, npl_citation_count, npl_resolved_citation_count
    ) VALUES ($1,$2,$3,$4,$5)`,
    [
      id,
      data.citesPatentCount ?? 0,
      data.citedByPatentCount ?? 0,
      data.nplCitationCount ?? 0,
      data.nplResolvedCitationCount ?? 0,
    ]
  );

  await client.query(
    `INSERT INTO sequence_details (patent_id, sequence_count) VALUES ($1,$2)`,
    [id, data.sequenceCount ?? 0]
  );

  const simpleJurisdictions = Array.isArray(data.simpleFamilyMemberJurisdictions)
    ? data.simpleFamilyMemberJurisdictions.map((s: any) => String(s).trim()).filter(Boolean)
    : [];
  const extendedJurisdictions = Array.isArray(data.extendedFamilyMemberJurisdictions)
    ? data.extendedFamilyMemberJurisdictions.map((s: any) => String(s).trim()).filter(Boolean)
    : [];

  await client.query(
    `INSERT INTO family_details (
      patent_id, simple_family_size, extended_family_size, simple_family_jurisdictions, extended_family_jurisdictions
    ) VALUES ($1,$2,$3,$4,$5)`,
    [
      id,
      data.simpleFamilySize ?? 0,
      data.extendedFamilySize ?? 0,
      simpleJurisdictions,
      extendedJurisdictions,
    ]
  );

  const simpleMembers = Array.isArray(data.simpleFamilyMembers)
    ? data.simpleFamilyMembers.map((s: any) => String(s).trim()).filter(Boolean)
    : [];
  const extendedMembers = Array.isArray(data.extendedFamilyMembers)
    ? data.extendedFamilyMembers.map((s: any) => String(s).trim()).filter(Boolean)
    : [];

  if (simpleMembers.length > 0 || extendedMembers.length > 0) {
    const pids: string[] = [];
    const types: string[] = [];
    const keys: string[] = [];
    const pos: number[] = [];
    simpleMembers.forEach((m: string, idx: number) => {
      pids.push(id);
      types.push('SIMPLE');
      keys.push(m);
      pos.push(idx);
    });
    extendedMembers.forEach((m: string, idx: number) => {
      pids.push(id);
      types.push('EXTENDED');
      keys.push(m);
      pos.push(idx);
    });
    await client.query(
      `INSERT INTO family_member (patent_id, family_type, member_key, position)
       SELECT * FROM UNNEST($1::text[], $2::varchar[], $3::text[], $4::int[])
       ON CONFLICT DO NOTHING`,
      [pids, types, keys, pos]
    );
  }

  const applicants = uniqueOrdered(data.applicants);
  if (applicants.length > 0) {
    await client.query(
      `INSERT INTO applicant (name) SELECT DISTINCT x FROM UNNEST($1::text[]) AS x ON CONFLICT (name) DO NOTHING`,
      [applicants]
    );
    const aRes = await client.query<{ id: number; name: string }>(
      'SELECT id, name FROM applicant WHERE name = ANY($1::text[])',
      [applicants]
    );
    const aMap = new Map(aRes.rows.map((r) => [r.name, r.id]));
    await client.query(
      `INSERT INTO patent_applicant (patent_id, applicant_id, position)
       SELECT * FROM UNNEST($1::text[], $2::int[], $3::int[])
       ON CONFLICT DO NOTHING`,
      [applicants.map(() => id), applicants.map((a) => aMap.get(a)!), applicants.map((_, idx) => idx)]
    );
  }

  const inventors = uniqueOrdered(data.inventors);
  if (inventors.length > 0) {
    await client.query(
      `INSERT INTO inventor (name) SELECT DISTINCT x FROM UNNEST($1::text[]) AS x ON CONFLICT (name) DO NOTHING`,
      [inventors]
    );
    const iRes = await client.query<{ id: number; name: string }>(
      'SELECT id, name FROM inventor WHERE name = ANY($1::text[])',
      [inventors]
    );
    const iMap = new Map(iRes.rows.map((r) => [r.name, r.id]));
    await client.query(
      `INSERT INTO patent_inventor (patent_id, inventor_id, position)
       SELECT * FROM UNNEST($1::text[], $2::int[], $3::int[])
       ON CONFLICT DO NOTHING`,
      [inventors.map(() => id), inventors.map((i) => iMap.get(i)!), inventors.map((_, idx) => idx)]
    );
  }

  const priorities = uniqueOrdered(data.priorityNumbers);
  if (priorities.length > 0) {
    await client.query(
      `INSERT INTO priority_details (priority_number) SELECT DISTINCT x FROM UNNEST($1::text[]) AS x ON CONFLICT (priority_number) DO NOTHING`,
      [priorities]
    );
    const pRes = await client.query<{ id: number; priority_number: string }>(
      'SELECT id, priority_number FROM priority_details WHERE priority_number = ANY($1::text[])',
      [priorities]
    );
    const pMap = new Map(pRes.rows.map((r) => [r.priority_number, r.id]));
    await client.query(
      `INSERT INTO patent_priority (patent_id, priority_id, position)
       SELECT * FROM UNNEST($1::text[], $2::int[], $3::int[])
       ON CONFLICT DO NOTHING`,
      [priorities.map(() => id), priorities.map((p) => pMap.get(p)!), priorities.map((_, idx) => idx)]
    );
  }

  const cpcList = uniqueOrdered(data.cpcClassifications);
  const ipcrList = uniqueOrdered(data.ipcrClassifications);
  if (cpcList.length > 0 || ipcrList.length > 0) {
    const schemes: string[] = [];
    const codes: string[] = [];
    const positions: number[] = [];
    cpcList.forEach((c, idx) => {
      schemes.push('CPC');
      codes.push(c);
      positions.push(idx);
    });
    ipcrList.forEach((c, idx) => {
      schemes.push('IPCR');
      codes.push(c);
      positions.push(idx);
    });

    await client.query(
      `INSERT INTO classification (scheme, code)
       SELECT DISTINCT s, c FROM UNNEST($1::varchar[], $2::text[]) AS t(s, c)
       ON CONFLICT (scheme, code) DO NOTHING`,
      [schemes, codes]
    );
    const cRes = await client.query<{ id: number; scheme: string; code: string }>(
      `SELECT c.id, c.scheme, c.code
       FROM classification c
       JOIN UNNEST($1::varchar[], $2::text[]) AS t(s, code)
         ON c.scheme = t.s AND c.code = t.code`,
      [schemes, codes]
    );
    const cMap = new Map(cRes.rows.map((r) => [`${r.scheme}::${r.code}`, r.id]));
    const classIds = schemes.map((s, idx) => cMap.get(`${s}::${codes[idx]}`)!);
    await client.query(
      `INSERT INTO patent_classification (patent_id, classification_id, position)
       SELECT * FROM UNNEST($1::text[], $2::int[], $3::int[])
       ON CONFLICT DO NOTHING`,
      [schemes.map(() => id), classIds, positions]
    );
  }

  return id;
}

function buildPatentFilterSql(filters: PatentFilterParams): { whereSql: string; params: any[] } {
  const conditions: string[] = ['pm.is_deleted = FALSE'];
  const params: any[] = [];
  const addParam = (val: any): string => {
    params.push(val);
    return `$${params.length}`;
  };

  if (filters.candidateIds) {
    const p = addParam(filters.candidateIds);
    conditions.push(`pm.id = ANY(${p}::text[])`);
  }

  if (filters.search) {
    const boolSql = parseBooleanQuerySql(filters.search, 'all', addParam);
    if (boolSql) {
      conditions.push(`(${boolSql})`);
    } else {
      const words = filters.search.split(/\s+/).filter(Boolean);
      for (const w of words) {
        const p = addParam(escapeLike(w));
        conditions.push(
          `(pm.title ILIKE ${p} ESCAPE '\\' OR COALESCE(pm.abstract, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(pd.display_key, '') ILIKE ${p} ESCAPE '\\' OR COALESCE(ad.application_number, '') ILIKE ${p} ESCAPE '\\' OR EXISTS (SELECT 1 FROM patent_applicant pa JOIN applicant a ON a.id = pa.applicant_id WHERE pa.patent_id = pm.id AND a.name ILIKE ${p} ESCAPE '\\') OR EXISTS (SELECT 1 FROM patent_inventor pi JOIN inventor i ON i.id = pi.inventor_id WHERE pi.patent_id = pm.id AND i.name ILIKE ${p} ESCAPE '\\'))`
        );
      }
    }
  }

  if (Array.isArray(filters.booleanClauses) && filters.booleanClauses.length > 0) {
    const clauseSql = buildSqlFromClauses(filters.booleanClauses, addParam);
    if (clauseSql) conditions.push(`(${clauseSql})`);
  }

  if (filters.jurisdiction) {
    const list = filters.jurisdiction
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (list.length > 0) {
      const p = addParam(list);
      conditions.push(`LOWER(TRIM(COALESCE(pd.jurisdiction, ''))) = ANY(${p}::text[])`);
    }
  }

  if (filters.publicationYear !== undefined && !isNaN(filters.publicationYear)) {
    const p = addParam(Number(filters.publicationYear));
    conditions.push(`pd.publication_year = ${p}`);
  } else {
    if (filters.minYear !== undefined && !isNaN(filters.minYear)) {
      const p = addParam(Number(filters.minYear));
      conditions.push(`pd.publication_year >= ${p}`);
    }
    if (filters.maxYear !== undefined && !isNaN(filters.maxYear)) {
      const p = addParam(Number(filters.maxYear));
      conditions.push(`pd.publication_year <= ${p}`);
    }
  }

  const applicantTerm = filters.applicant || filters.assignee;
  if (applicantTerm && applicantTerm.trim()) {
    const p = addParam(escapeLike(applicantTerm.trim()));
    conditions.push(
      `EXISTS (SELECT 1 FROM patent_applicant pa JOIN applicant a ON a.id = pa.applicant_id WHERE pa.patent_id = pm.id AND a.name ILIKE ${p} ESCAPE '\\')`
    );
  }

  if (filters.inventor && filters.inventor.trim()) {
    const p = addParam(escapeLike(filters.inventor.trim()));
    conditions.push(
      `EXISTS (SELECT 1 FROM patent_inventor pi JOIN inventor i ON i.id = pi.inventor_id WHERE pi.patent_id = pm.id AND i.name ILIKE ${p} ESCAPE '\\')`
    );
  }

  if (filters.cpc && filters.cpc.trim()) {
    const p = addParam(escapeLike(filters.cpc.trim()));
    conditions.push(
      `EXISTS (SELECT 1 FROM patent_classification pc JOIN classification c ON c.id = pc.classification_id WHERE pc.patent_id = pm.id AND c.scheme = 'CPC' AND c.code ILIKE ${p} ESCAPE '\\')`
    );
  }

  if (filters.ipcr && filters.ipcr.trim()) {
    const p = addParam(escapeLike(filters.ipcr.trim()));
    conditions.push(
      `EXISTS (SELECT 1 FROM patent_classification pc JOIN classification c ON c.id = pc.classification_id WHERE pc.patent_id = pm.id AND c.scheme = 'IPCR' AND c.code ILIKE ${p} ESCAPE '\\')`
    );
  }

  if (filters.legalStatus) {
    const statuses = filters.legalStatus
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (statuses.length > 0) {
      const p = addParam(statuses);
      conditions.push(`LOWER(TRIM(COALESCE(ls.status, ''))) = ANY(${p}::text[])`);
    }
  }

  if (filters.documentType && filters.documentType.trim()) {
    const p = addParam(filters.documentType.trim().toLowerCase());
    conditions.push(`LOWER(TRIM(COALESCE(dd.document_type, ''))) = ${p}`);
  }

  if (filters.fullText !== undefined && filters.fullText !== '' && filters.fullText !== 'all') {
    const val = String(filters.fullText).toLowerCase();
    if (val === 'yes' || val === 'true') {
      conditions.push('dd.has_full_text = TRUE');
    } else if (val === 'no' || val === 'false') {
      conditions.push('dd.has_full_text = FALSE');
    }
  }

  if (filters.applicationNumber && filters.applicationNumber.trim()) {
    const p = addParam(filters.applicationNumber.trim().toLowerCase());
    conditions.push(`LOWER(TRIM(COALESCE(ad.application_number, ''))) = ${p}`);
  }

  if (filters.fromDate) {
    const p = addParam(new Date(filters.fromDate).toISOString().slice(0, 10));
    conditions.push(`pd.publication_date >= ${p}::date`);
  }
  if (filters.toDate) {
    const p = addParam(new Date(filters.toDate).toISOString().slice(0, 10));
    conditions.push(`pd.publication_date <= ${p}::date`);
  }

  if (filters.applicationFromDate) {
    const p = addParam(new Date(filters.applicationFromDate).toISOString().slice(0, 10));
    conditions.push(`ad.application_date >= ${p}::date`);
  }
  if (filters.applicationToDate) {
    const p = addParam(new Date(filters.applicationToDate).toISOString().slice(0, 10));
    conditions.push(`ad.application_date <= ${p}::date`);
  }

  if (filters.title && filters.title.trim()) {
    const titleVal = filters.title.trim();
    const boolTitle = parseBooleanQuerySql(titleVal, 'title', addParam);
    if (boolTitle) {
      conditions.push(`(${boolTitle})`);
    } else {
      const p = addParam(escapeLike(titleVal));
      conditions.push(`pm.title ILIKE ${p} ESCAPE '\\'`);
    }
  }

  if (filters.abstract && filters.abstract.trim()) {
    const abstractVal = filters.abstract.trim();
    const boolAbstract = parseBooleanQuerySql(abstractVal, 'abstract', addParam);
    if (boolAbstract) {
      conditions.push(`(${boolAbstract})`);
    } else {
      const p = addParam(escapeLike(abstractVal));
      conditions.push(`COALESCE(pm.abstract, '') ILIKE ${p} ESCAPE '\\'`);
    }
  }

  if (filters.publicationNumber && filters.publicationNumber.trim()) {
    const p = addParam(escapeLike(filters.publicationNumber.trim()));
    conditions.push(`COALESCE(pd.display_key, '') ILIKE ${p} ESCAPE '\\'`);
  }

  if (filters.priorityNumber && filters.priorityNumber.trim()) {
    const p = addParam(escapeLike(filters.priorityNumber.trim()));
    conditions.push(
      `EXISTS (SELECT 1 FROM patent_priority pp JOIN priority_details pr ON pr.id = pp.priority_id WHERE pp.patent_id = pm.id AND pr.priority_number ILIKE ${p} ESCAPE '\\')`
    );
  }

  return {
    whereSql: `WHERE ${conditions.join(' AND ')}`,
    params,
  };
}

function buildSortSql(sortParam?: string, sortOrder?: string): string {
  if (sortParam === 'publicationDate_desc') {
    return 'ORDER BY pd.publication_date DESC NULLS LAST, pd.publication_year DESC NULLS LAST, pm.id ASC';
  }
  if (sortParam === 'publicationDate_asc') {
    return 'ORDER BY pd.publication_date ASC NULLS LAST, pd.publication_year ASC NULLS LAST, pm.id ASC';
  }
  if (sortParam === 'applicationDate_desc') {
    return 'ORDER BY ad.application_date DESC NULLS LAST, pm.id ASC';
  }
  if (sortParam === 'title_asc') {
    return 'ORDER BY pm.title ASC NULLS LAST, pm.id ASC';
  }
  if (sortParam) {
    const dir = sortOrder === 'asc' ? 'ASC' : 'DESC';
    const colMap: Record<string, string> = {
      createdAt: 'pm.created_at',
      title: 'pm.title',
      publicationDate: 'pd.publication_date',
      publicationYear: 'pd.publication_year',
      applicationDate: 'ad.application_date',
      jurisdiction: 'pd.jurisdiction',
      legalStatus: 'ls.status',
    };
    const col = colMap[sortParam];
    if (col) return `ORDER BY ${col} ${dir} NULLS LAST, pm.id ASC`;
  }
  return 'ORDER BY pm.created_at DESC, pm.id ASC';
}

export const Patent = {
  async countDocuments(filter: { isDeleted?: boolean } = {}): Promise<number> {
    const whereSql =
      filter.isDeleted === true
        ? 'WHERE is_deleted = TRUE'
        : 'WHERE is_deleted = FALSE';
    const res = await query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM patent_master ${whereSql}`
    );
    return parseInt(res.rows[0]?.count || '0', 10);
  },

  async findById(id: string): Promise<IPatent | null> {
    if (!id || !isValidId(id)) return null;
    const res = await query(
      `${PATENT_SELECT_SQL} WHERE pm.id = $1 AND pm.is_deleted = FALSE LIMIT 1`,
      [id]
    );
    return res.rows[0] ? hydratePatentRow(res.rows[0]) : null;
  },

  async findByIds(ids: string[]): Promise<IPatent[]> {
    if (!ids || ids.length === 0) return [];
    const res = await query(
      `${PATENT_SELECT_SQL} WHERE pm.id = ANY($1::text[]) AND pm.is_deleted = FALSE`,
      [ids]
    );
    return res.rows.map(hydratePatentRow);
  },

  async findDuplicate(params: {
    displayKey?: string;
    lensId?: string;
    jurisdiction?: string;
    applicationNumber?: string;
  }): Promise<{ _id: string; displayKey?: string; lensId?: string; applicationNumber?: string } | null> {
    const conditions: string[] = [];
    const sqlParams: any[] = [];

    if (params.displayKey) {
      sqlParams.push(params.displayKey);
      conditions.push(`pd.display_key = $${sqlParams.length}`);
    }
    if (params.lensId) {
      sqlParams.push(params.lensId);
      conditions.push(`pd.lens_id = $${sqlParams.length}`);
    }
    if (params.jurisdiction && params.applicationNumber) {
      sqlParams.push(params.jurisdiction, params.applicationNumber);
      conditions.push(
        `(pd.jurisdiction = $${sqlParams.length - 1} AND ad.application_number = $${sqlParams.length})`
      );
    }

    if (conditions.length === 0) return null;

    const res = await query<{
      id: string;
      display_key: string | null;
      lens_id: string | null;
      application_number: string | null;
    }>(
      `SELECT pm.id, pd.display_key, pd.lens_id, ad.application_number
       FROM patent_master pm
       LEFT JOIN publication_details pd ON pd.patent_id = pm.id
       LEFT JOIN application_details ad ON ad.patent_id = pm.id
       WHERE pm.is_deleted = FALSE AND (${conditions.join(' OR ')})
       LIMIT 1`,
      sqlParams
    );

    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      _id: r.id,
      displayKey: r.display_key ?? undefined,
      lensId: r.lens_id ?? undefined,
      applicationNumber: r.application_number ?? undefined,
    };
  },

  async getExistingKeys(): Promise<Array<{ displayKey?: string; lensId?: string }>> {
    const res = await query<{ display_key: string | null; lens_id: string | null }>(
      `SELECT pd.display_key, pd.lens_id
       FROM patent_master pm
       JOIN publication_details pd ON pd.patent_id = pm.id
       WHERE pm.is_deleted = FALSE
         AND (pd.display_key IS NOT NULL OR pd.lens_id IS NOT NULL)`
    );
    return res.rows.map((r) => ({
      displayKey: r.display_key ?? undefined,
      lensId: r.lens_id ?? undefined,
    }));
  },

  async create(data: Record<string, any>): Promise<IPatent> {
    const id = await withTransaction((client) => insertPatentInsideTx(client, data));
    const created = await Patent.findById(id);
    if (!created) throw new Error('Failed to retrieve created patent');
    return created;
  },

  async insertMany(docs: Array<Record<string, any>>): Promise<number> {
    if (docs.length === 0) return 0;
    return withTransaction(async (client) => {
      let inserted = 0;
      for (const doc of docs) {
        await insertPatentInsideTx(client, doc);
        inserted++;
      }
      return inserted;
    });
  },

  async softDelete(id: string, deletedBy?: string): Promise<IPatent | null> {
    if (!id || !isValidId(id)) return null;
    const existing = await Patent.findById(id);
    if (!existing) return null;

    await query(
      `UPDATE patent_master
       SET is_deleted = TRUE, deleted_at = NOW(), deleted_by = $2, updated_at = NOW()
       WHERE id = $1 AND is_deleted = FALSE`,
      [id, deletedBy || null]
    );

    existing.isDeleted = true;
    existing.deletedAt = new Date();
    existing.deletedBy = deletedBy;
    return existing;
  },

  async getStats(): Promise<{
    totalPatents: number;
    recentlyAdded: number;
    hasFullTextCount: number;
    topJurisdictions: Array<{ _id: string; count: number }>;
    legalStatuses: Array<{ _id: string; count: number }>;
  }> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [totalRes, recentRes, fullTextRes, jurRes, statusRes] = await Promise.all([
      query<{ count: string }>('SELECT COUNT(*)::text AS count FROM patent_master WHERE is_deleted = FALSE'),
      query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM patent_master WHERE is_deleted = FALSE AND created_at >= $1',
        [thirtyDaysAgo]
      ),
      query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM patent_master pm
         JOIN document_details dd ON dd.patent_id = pm.id
         WHERE pm.is_deleted = FALSE AND dd.has_full_text = TRUE`
      ),
      query<{ _id: string; count: string }>(
        `SELECT UPPER(TRIM(pd.jurisdiction)) AS _id, COUNT(*)::text AS count
         FROM patent_master pm
         JOIN publication_details pd ON pd.patent_id = pm.id
         WHERE pm.is_deleted = FALSE
           AND pd.jurisdiction IS NOT NULL
           AND TRIM(pd.jurisdiction) ~ '^[A-Za-z]{2,4}$'
         GROUP BY UPPER(TRIM(pd.jurisdiction))
         ORDER BY COUNT(*) DESC
         LIMIT 5`
      ),
      query<{ _id: string; count: string }>(
        `SELECT UPPER(TRIM(ls.status)) AS _id, COUNT(*)::text AS count
         FROM patent_master pm
         JOIN legal_status ls ON ls.patent_id = pm.id
         WHERE pm.is_deleted = FALSE
           AND ls.status IS NOT NULL
           AND TRIM(ls.status) ~ '^[A-Za-z\\s_-]{2,20}$'
         GROUP BY UPPER(TRIM(ls.status))
         ORDER BY COUNT(*) DESC
         LIMIT 5`
      ),
    ]);

    return {
      totalPatents: parseInt(totalRes.rows[0]?.count || '0', 10),
      recentlyAdded: parseInt(recentRes.rows[0]?.count || '0', 10),
      hasFullTextCount: parseInt(fullTextRes.rows[0]?.count || '0', 10),
      topJurisdictions: jurRes.rows.map((r) => ({ _id: r._id, count: parseInt(r.count, 10) })),
      legalStatuses: statusRes.rows.map((r) => ({ _id: r._id, count: parseInt(r.count, 10) })),
    };
  },

  async getFilterOptions(): Promise<{
    jurisdictions: string[];
    years: number[];
    legalStatuses: string[];
    documentTypes: string[];
  }> {
    const [jurRes, yrRes, stRes, dtRes] = await Promise.all([
      query<{ val: string }>(
        `SELECT DISTINCT UPPER(TRIM(pd.jurisdiction)) AS val
         FROM patent_master pm
         JOIN publication_details pd ON pd.patent_id = pm.id
         WHERE pm.is_deleted = FALSE
           AND pd.jurisdiction IS NOT NULL
           AND TRIM(pd.jurisdiction) ~ '^[A-Za-z]{2,4}$'
         ORDER BY val ASC`
      ),
      query<{ val: number }>(
        `SELECT DISTINCT pd.publication_year AS val
         FROM patent_master pm
         JOIN publication_details pd ON pd.patent_id = pm.id
         WHERE pm.is_deleted = FALSE
           AND pd.publication_year BETWEEN 1700 AND 2050
         ORDER BY val DESC`
      ),
      query<{ val: string }>(
        `SELECT DISTINCT UPPER(TRIM(ls.status)) AS val
         FROM patent_master pm
         JOIN legal_status ls ON ls.patent_id = pm.id
         WHERE pm.is_deleted = FALSE
           AND ls.status IS NOT NULL
           AND TRIM(ls.status) ~ '^[A-Za-z\\s_-]{2,20}$'
         ORDER BY val ASC`
      ),
      query<{ val: string }>(
        `SELECT DISTINCT TRIM(dd.document_type) AS val
         FROM patent_master pm
         JOIN document_details dd ON dd.patent_id = pm.id
         WHERE pm.is_deleted = FALSE
           AND dd.document_type IS NOT NULL
           AND TRIM(dd.document_type) ~ '^[A-Za-z\\s_-]{2,30}$'
         ORDER BY val ASC`
      ),
    ]);

    return {
      jurisdictions: jurRes.rows.map((r) => r.val),
      years: yrRes.rows.map((r) => Number(r.val)),
      legalStatuses: stRes.rows.map((r) => r.val),
      documentTypes: dtRes.rows.map((r) => r.val),
    };
  },

  async searchAndPaginate(
    filters: PatentFilterParams,
    sortParam: string | undefined,
    sortOrder: string | undefined,
    skip: number,
    limit: number
  ): Promise<{ patents: IPatent[]; total: number }> {
    const { whereSql, params } = buildPatentFilterSql(filters);
    const sortSql = buildSortSql(sortParam, sortOrder);

    const countSql = `
      SELECT COUNT(*)::text AS count
      FROM patent_master pm
      LEFT JOIN publication_details pd ON pd.patent_id = pm.id
      LEFT JOIN application_details ad ON ad.patent_id = pm.id
      LEFT JOIN document_details dd ON dd.patent_id = pm.id
      LEFT JOIN legal_status ls ON ls.patent_id = pm.id
      ${whereSql}
    `;

    const dataParams = [...params, limit, skip];
    const idsSql = `
      SELECT pm.id
      FROM patent_master pm
      LEFT JOIN publication_details pd ON pd.patent_id = pm.id
      LEFT JOIN application_details ad ON ad.patent_id = pm.id
      LEFT JOIN document_details dd ON dd.patent_id = pm.id
      LEFT JOIN legal_status ls ON ls.patent_id = pm.id
      ${whereSql}
      ${sortSql}
      LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}
    `;

    const [countRes, idsRes] = await Promise.all([
      query<{ count: string }>(countSql, params),
      query<{ id: string }>(idsSql, dataParams),
    ]);

    const total = parseInt(countRes.rows[0]?.count || '0', 10);
    const pageIds = idsRes.rows.map((r) => r.id);
    if (pageIds.length === 0) {
      return { patents: [], total };
    }

    const hydrated = await Patent.findByIds(pageIds);
    const byId = new Map(hydrated.map((p) => [p._id, p]));
    const ordered = pageIds.map((id) => byId.get(id)).filter((p): p is IPatent => Boolean(p));

    return { patents: ordered, total };
  },

  async filterCandidateIds(candidateIds: string[], filters: PatentFilterParams): Promise<string[]> {
    if (candidateIds.length === 0) return [];
    const { whereSql, params } = buildPatentFilterSql({ ...filters, candidateIds });

    const sql = `
      SELECT pm.id
      FROM patent_master pm
      LEFT JOIN publication_details pd ON pd.patent_id = pm.id
      LEFT JOIN application_details ad ON ad.patent_id = pm.id
      LEFT JOIN document_details dd ON dd.patent_id = pm.id
      LEFT JOIN legal_status ls ON ls.patent_id = pm.id
      ${whereSql}
    `;
    const res = await query<{ id: string }>(sql, params);
    return res.rows.map((r) => r.id);
  },

  async streamActiveBatch(lastId: string | null, limit: number): Promise<IPatent[]> {
    const params: any[] = [];
    let afterClause = '';
    if (lastId) {
      params.push(lastId);
      afterClause = `AND pm.id > $${params.length}`;
    }
    params.push(limit);

    const res = await query(
      `${PATENT_SELECT_SQL}
       WHERE pm.is_deleted = FALSE ${afterClause}
       ORDER BY pm.id ASC
       LIMIT $${params.length}`,
      params
    );
    return res.rows.map(hydratePatentRow);
  },
};
