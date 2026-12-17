import { z } from 'zod';
import { parseAndNormalizeDate } from '../../E3_QueryRetrieval/dateParser';

const optionalString = z.string().trim().optional().or(z.literal(''));
const optionalNumber = z.preprocess(
  (val) => (val === '' || val === null || val === undefined ? undefined : Number(val)),
  z.number().int().min(0).optional()
);
const optionalDate = z.preprocess((val) => {
  if (val === null || val === undefined || val === '' || val === 'null' || val === 'undefined' || val === '-') {
    return undefined;
  }
  if (val instanceof Date) {
    return isNaN(val.getTime()) ? undefined : val;
  }
  const result = parseAndNormalizeDate(val, 'DMY');
  if (result.isValid && result.normalized) {
    return new Date(`${result.normalized}T00:00:00.000Z`);
  }
  return undefined;
}, z.date().optional());

const stringArray = z.preprocess((val) => {
  if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
  if (typeof val === 'string' && val.trim()) {
    // Split by semicolons, double pipes, or commas
    return val
      .split(/[;,|]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}, z.array(z.string()).default([]));

const optionalUrl = z.string().trim().refine((val) => {
  if (!val) return true;
  try {
    const url = new URL(val);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}, 'Must be a valid URL starting with http:// or https://').optional().or(z.literal(''));

export const patentInputSchema = z.object({
  // Publication Information
  jurisdiction: optionalString,
  kind: optionalString,
  displayKey: optionalString,
  lensId: optionalString,
  publicationDate: optionalDate,
  publicationYear: z.preprocess(
    (val) => (val === '' || val === null || val === undefined ? undefined : Number(val)),
    z.number().int().min(1700).max(2050).optional()
  ),
  title: z.string().trim().min(2, 'Patent title is required (minimum 2 characters)').max(1000),
  abstract: optionalString,
  documentType: optionalString,
  hasFullText: z.preprocess((val) => {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'string') {
      const v = val.toLowerCase().trim();
      return v === 'true' || v === 'yes' || v === '1';
    }
    return false;
  }, z.boolean().default(false)),

  // Application and Priority Information
  applicationNumber: optionalString,
  applicationDate: optionalDate,
  priorityNumbers: stringArray,
  earliestPriorityDate: optionalDate,

  // People and Organizations
  applicants: stringArray,
  inventors: stringArray,

  // Classification Information
  cpcClassifications: stringArray,
  ipcrClassifications: stringArray,

  // Citation Information
  citesPatentCount: optionalNumber,
  citedByPatentCount: optionalNumber,
  nplCitationCount: optionalNumber,
  nplResolvedCitationCount: optionalNumber,

  // Patent Family Information
  simpleFamilySize: optionalNumber,
  simpleFamilyMembers: stringArray,
  simpleFamilyMemberJurisdictions: stringArray,
  extendedFamilySize: optionalNumber,
  extendedFamilyMembers: stringArray,
  extendedFamilyMemberJurisdictions: stringArray,

  // Additional Information
  sequenceCount: optionalNumber,
  legalStatus: optionalString,
  originalPatentUrl: optionalUrl,
});

export type PatentInput = z.infer<typeof patentInputSchema>;

// Detailed attribute schema metadata exposed dynamically to frontend
export interface PatentAttributeMeta {
  key: string;
  label: string;
  category: string;
  type: 'string' | 'number' | 'date' | 'boolean' | 'array' | 'url';
  required: boolean;
  description: string;
  aliases: string[];
}

export const PATENT_ATTRIBUTES_METADATA: PatentAttributeMeta[] = [
  // Publication Information
  { key: 'jurisdiction', label: 'Jurisdiction', category: 'Publication Information', type: 'string', required: false, description: '2-letter country or authority code (e.g. US, EP, WO, IN)', aliases: ['jurisdiction', 'country', 'country code'] },
  { key: 'kind', label: 'Kind Code', category: 'Publication Information', type: 'string', required: false, description: 'Patent kind code (e.g. A1, B2)', aliases: ['kind', 'kind_code', 'kind code'] },
  { key: 'displayKey', label: 'Display Key', category: 'Publication Information', type: 'string', required: false, description: 'Human-readable patent identifier key', aliases: ['displaykey', 'display_key', 'display key', 'publication number', 'pub_num'] },
  { key: 'lensId', label: 'Lens ID', category: 'Publication Information', type: 'string', required: false, description: 'Global Lens platform patent identifier', aliases: ['lensid', 'lens_id', 'lens id'] },
  { key: 'publicationDate', label: 'Publication Date', category: 'Publication Information', type: 'date', required: false, description: 'Date patent was published (YYYY-MM-DD)', aliases: ['publicationdate', 'publication_date', 'publication date', 'pub_date'] },
  { key: 'publicationYear', label: 'Publication Year', category: 'Publication Information', type: 'number', required: false, description: 'Year of publication (e.g. 2021)', aliases: ['publicationyear', 'publication_year', 'publication year', 'pub_year', 'year'] },
  { key: 'title', label: 'Title', category: 'Publication Information', type: 'string', required: true, description: 'Official patent specification title', aliases: ['title', 'patent_title', 'patent title', 'name'] },
  { key: 'abstract', label: 'Abstract', category: 'Publication Information', type: 'string', required: false, description: 'Summary of the invention or patent disclosure', aliases: ['abstract', 'description', 'summary'] },
  { key: 'documentType', label: 'Document Type', category: 'Publication Information', type: 'string', required: false, description: 'Type of patent document (e.g. Granted Patent, Application)', aliases: ['documenttype', 'document_type', 'document type', 'doc_type'] },
  { key: 'hasFullText', label: 'Has Full Text', category: 'Publication Information', type: 'boolean', required: false, description: 'Whether full-text description/claims are available', aliases: ['hasfulltext', 'has_full_text', 'has full text', 'full_text'] },

  // Application and Priority Information
  { key: 'applicationNumber', label: 'Application Number', category: 'Application & Priority Information', type: 'string', required: false, description: 'Official application filing number', aliases: ['applicationnumber', 'application_number', 'application number', 'app_num', 'filing_number'] },
  { key: 'applicationDate', label: 'Application Date', category: 'Application & Priority Information', type: 'date', required: false, description: 'Filing date of the application (YYYY-MM-DD)', aliases: ['applicationdate', 'application_date', 'application date', 'filing_date'] },
  { key: 'priorityNumbers', label: 'Priority Numbers', category: 'Application & Priority Information', type: 'array', required: false, description: 'Priority application numbers', aliases: ['prioritynumbers', 'priority_numbers', 'priority numbers'] },
  { key: 'earliestPriorityDate', label: 'Earliest Priority Date', category: 'Application & Priority Information', type: 'date', required: false, description: 'Earliest priority filing date', aliases: ['earliestprioritydate', 'earliest_priority_date', 'earliest priority date'] },

  // People and Organizations
  { key: 'applicants', label: 'Applicants', category: 'People & Organizations', type: 'array', required: false, description: 'Applicant or assignee organizations/individuals', aliases: ['applicants', 'applicant', 'assignee', 'assignees', 'organization'] },
  { key: 'inventors', label: 'Inventors', category: 'People & Organizations', type: 'array', required: false, description: 'Named inventors of the patented technology', aliases: ['inventors', 'inventor', 'authors'] },

  // Classification Information
  { key: 'cpcClassifications', label: 'CPC Classifications', category: 'Classifications', type: 'array', required: false, description: 'Cooperative Patent Classification codes', aliases: ['cpcclassifications', 'cpc_classifications', 'cpc classifications', 'cpc', 'cpc_codes'] },
  { key: 'ipcrClassifications', label: 'IPCR Classifications', category: 'Classifications', type: 'array', required: false, description: 'International Patent Classification codes', aliases: ['ipcrclassifications', 'ipcr_classifications', 'ipcr classifications', 'ipc', 'ipcr', 'ipc_codes'] },

  // Citation Information
  { key: 'citesPatentCount', label: 'Cites Patent Count', category: 'Citation Overview', type: 'number', required: false, description: 'Number of patents cited by this invention', aliases: ['citespatentcount', 'cites_patent_count', 'cites patent count', 'cited_patents'] },
  { key: 'citedByPatentCount', label: 'Cited by Patent Count', category: 'Citation Overview', type: 'number', required: false, description: 'Number of later patents citing this record', aliases: ['citedbypatentcount', 'cited_by_patent_count', 'cited by patent count', 'citations_count'] },
  { key: 'nplCitationCount', label: 'NPL Citation Count', category: 'Citation Overview', type: 'number', required: false, description: 'Non-Patent Literature citations count', aliases: ['nplcitationcount', 'npl_citation_count', 'npl citation count', 'npl_citations'] },
  { key: 'nplResolvedCitationCount', label: 'NPL Resolved Citation Count', category: 'Citation Overview', type: 'number', required: false, description: 'Resolved Non-Patent Literature citations count', aliases: ['nplresolvedcitationcount', 'npl_resolved_citation_count', 'npl resolved citation count'] },

  // Patent Family Information
  { key: 'simpleFamilySize', label: 'Simple Family Size', category: 'Patent Family', type: 'number', required: false, description: 'Total members in simple patent family', aliases: ['simplefamilysize', 'simple_family_size', 'simple family size'] },
  { key: 'simpleFamilyMembers', label: 'Simple Family Members', category: 'Patent Family', type: 'array', required: false, description: 'Identifiers of simple family member patents', aliases: ['simplefamilymembers', 'simple_family_members', 'simple family members'] },
  { key: 'simpleFamilyMemberJurisdictions', label: 'Simple Family Jurisdictions', category: 'Patent Family', type: 'array', required: false, description: 'Jurisdictions covered by simple family', aliases: ['simplefamilymemberjurisdictions', 'simple_family_member_jurisdictions', 'simple family member jurisdictions'] },
  { key: 'extendedFamilySize', label: 'Extended Family Size', category: 'Patent Family', type: 'number', required: false, description: 'Total members in extended patent family', aliases: ['extendedfamilysize', 'extended_family_size', 'extended family size'] },
  { key: 'extendedFamilyMembers', label: 'Extended Family Members', category: 'Patent Family', type: 'array', required: false, description: 'Identifiers of extended family member patents', aliases: ['extendedfamilymembers', 'extended_family_members', 'extended family members'] },
  { key: 'extendedFamilyMemberJurisdictions', label: 'Extended Family Jurisdictions', category: 'Patent Family', type: 'array', required: false, description: 'Jurisdictions covered by extended family', aliases: ['extendedfamilymemberjurisdictions', 'extended_family_member_jurisdictions', 'extended family member jurisdictions'] },

  // Additional Information
  { key: 'sequenceCount', label: 'Sequence Count', category: 'Additional Information', type: 'number', required: false, description: 'Biological or nucleotide sequence count', aliases: ['sequencecount', 'sequence_count', 'sequence count'] },
  { key: 'legalStatus', label: 'Legal Status', category: 'Additional Information', type: 'string', required: false, description: 'Current legal standing (Active, Pending, Expired, etc.)', aliases: ['legalstatus', 'legal_status', 'legal status', 'status'] },
  { key: 'originalPatentUrl', label: 'Original Patent URL', category: 'Additional Information', type: 'url', required: false, description: 'Direct external link to official patent specification', aliases: ['originalpatenturl', 'original_patent_url', 'original patent url', 'patent_url', 'url', 'link'] },
];
