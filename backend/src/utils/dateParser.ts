/**
 * PatentFind Flexible Date Parser and Normalizer
 *
 * Supports:
 * 1. ISO format: YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
 * 2. International/European/Indian: DD-MM-YYYY, DD/MM/YYYY, DD.MM.YYYY
 * 3. US format: MM-DD-YYYY, MM/DD/YYYY, MM.DD.YYYY
 * 4. Single-digit day and month: e.g. 5/4/2025, 2025-4-5
 * 5. Compact 8-digit strings: YYYYMMDD (common in patent databases like USPTO/EPO/Lens)
 * 6. Excel date serial numbers (1900 date system, e.g. 45181 -> 2023-09-12)
 *
 * Strict calendar validation:
 * - Rejects Feb 30, Apr 31, 99-99-2025
 * - Accounts for leap years in February
 * - Rejects loose parsing that silently shifts invalid calendar dates
 *
 * Ambiguous date handling:
 * - If day <= 12 and month <= 12 (e.g. 04-05-2025), uses the explicitly configured convention:
 *   - 'DMY' (default): 04-05-2025 -> 4 May 2025 (2025-05-04)
 *   - 'MDY': 04-05-2025 -> April 5 2025 (2025-04-05)
 *
 * Output:
 * - Always normalizes valid dates to strict 'YYYY-MM-DD' string
 */

export type DateConvention = 'DMY' | 'MDY';

export interface DateParseResult {
  isValid: boolean;
  isEmpty: boolean;
  isAmbiguous: boolean;
  original: string;
  normalized?: string; // YYYY-MM-DD
  dateObj?: Date;
  interpretedFormat?: string; // e.g. 'YYYY-MM-DD', 'DD/MM/YYYY', 'Excel Serial', etc.
  error?: string;
  suggestion?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Returns the number of days in a given month and year, accurately handling leap years.
 */
export function getDaysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0;
  if (month === 2) {
    const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return isLeap ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(month)) {
    return 30;
  }
  return 31;
}

/**
 * Validates whether year, month, and day form a real, valid calendar date.
 */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1700 || year > 2060) return false;
  if (month < 1 || month > 12) return false;
  const maxDays = getDaysInMonth(year, month);
  if (day < 1 || day > maxDays) return false;
  return true;
}

/**
 * Formats year, month, and day into strict YYYY-MM-DD.
 */
export function formatYMD(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses and normalizes an input date string or number.
 *
 * @param input Raw date value from CSV or manual entry
 * @param convention 'DMY' (DD-MM-YYYY) or 'MDY' (MM-DD-YYYY) for ambiguous cases
 */
export function parseAndNormalizeDate(
  input: unknown,
  convention: DateConvention = 'DMY'
): DateParseResult {
  // 1. Handle empty / null / undefined / whitespace
  if (input === null || input === undefined) {
    return { isValid: true, isEmpty: true, isAmbiguous: false, original: '' };
  }

  const rawStr = String(input).trim();
  if (rawStr === '' || rawStr.toLowerCase() === 'null' || rawStr.toLowerCase() === 'undefined' || rawStr === '-' || rawStr.toLowerCase() === 'n/a') {
    return { isValid: true, isEmpty: true, isAmbiguous: false, original: rawStr };
  }

  // 2. Check for Excel Serial Date Number
  // Excel date numbers are typically between 1 (1900-01-01) and ~60000 (around year 2064)
  // Can be passed as number or numeric string like "45181" or "45181.0"
  if (/^\d{1,5}(\.\d+)?$/.test(rawStr)) {
    const num = Math.floor(Number(rawStr));
    if (num >= 1 && num <= 65000) {
      // Excel 1900 leap year bug:
      // Excel erroneously considers 1900 as a leap year (day 60 = 1900-02-29).
      // For serial numbers >= 61, the offset from Unix Epoch (1970-01-01 = 25569) is exact.
      const daysSinceEpoch = num >= 61 ? num - 25569 : num - 25568;
      const ms = daysSinceEpoch * 86400 * 1000;
      const d = new Date(ms);

      const year = d.getUTCFullYear();
      const month = d.getUTCMonth() + 1;
      const day = d.getUTCDate();

      if (isValidCalendarDate(year, month, day)) {
        const normalized = formatYMD(year, month, day);
        return {
          isValid: true,
          isEmpty: false,
          isAmbiguous: false,
          original: rawStr,
          normalized,
          dateObj: new Date(`${normalized}T00:00:00.000Z`),
          interpretedFormat: `Excel Serial (${num})`,
        };
      }
    }
  }

  // 3. Compact 8-digit date string: YYYYMMDD (e.g. 20250912)
  if (/^\d{8}$/.test(rawStr)) {
    const year = parseInt(rawStr.substring(0, 4), 10);
    const month = parseInt(rawStr.substring(4, 6), 10);
    const day = parseInt(rawStr.substring(6, 8), 10);

    if (!isValidCalendarDate(year, month, day)) {
      return {
        isValid: false,
        isEmpty: false,
        isAmbiguous: false,
        original: rawStr,
        error: `Invalid calendar date in YYYYMMDD format (${rawStr}).`,
        suggestion: 'Ensure the month is 1-12 and day does not exceed days in the month.',
      };
    }

    const normalized = formatYMD(year, month, day);
    return {
      isValid: true,
      isEmpty: false,
      isAmbiguous: false,
      original: rawStr,
      normalized,
      dateObj: new Date(`${normalized}T00:00:00.000Z`),
      interpretedFormat: 'YYYYMMDD',
    };
  }

  // 4. Pattern: Year first -> YYYY[-/. ]MM[-/. ]DD
  const ymdMatch = rawStr.match(/^(\d{4})[-/. ](\d{1,2})[-/. ](\d{1,2})(?:[ T].*)?$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);

    if (!isValidCalendarDate(year, month, day)) {
      const maxDays = getDaysInMonth(year, month);
      return {
        isValid: false,
        isEmpty: false,
        isAmbiguous: false,
        original: rawStr,
        error: `Invalid calendar date: ${MONTH_NAMES[month - 1] || 'Month ' + month} ${year} does not have ${day} days (maximum is ${maxDays}).`,
        suggestion: 'Provide a valid calendar day.',
      };
    }

    const normalized = formatYMD(year, month, day);
    return {
      isValid: true,
      isEmpty: false,
      isAmbiguous: false,
      original: rawStr,
      normalized,
      dateObj: new Date(`${normalized}T00:00:00.000Z`),
      interpretedFormat: 'YYYY-MM-DD',
    };
  }

  // 5. Pattern: Year last -> P1[-/. ]P2[-/. ]YYYY
  const dmyOrMdyMatch = rawStr.match(/^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{4})(?:[ T].*)?$/);
  if (dmyOrMdyMatch) {
    const p1 = parseInt(dmyOrMdyMatch[1], 10);
    const p2 = parseInt(dmyOrMdyMatch[2], 10);
    const year = parseInt(dmyOrMdyMatch[3], 10);

    // Case 5a: p1 > 12 and p2 <= 12 -> Unambiguously DD-MM-YYYY
    if (p1 > 12 && p2 <= 12) {
      const day = p1;
      const month = p2;

      if (!isValidCalendarDate(year, month, day)) {
        const maxDays = getDaysInMonth(year, month);
        return {
          isValid: false,
          isEmpty: false,
          isAmbiguous: false,
          original: rawStr,
          error: `Invalid calendar date: ${MONTH_NAMES[month - 1]} ${year} does not have ${day} days (maximum is ${maxDays}).`,
          suggestion: 'Check the day value.',
        };
      }

      const normalized = formatYMD(year, month, day);
      return {
        isValid: true,
        isEmpty: false,
        isAmbiguous: false,
        original: rawStr,
        normalized,
        dateObj: new Date(`${normalized}T00:00:00.000Z`),
        interpretedFormat: 'DD/MM/YYYY (Unambiguous)',
      };
    }

    // Case 5b: p1 <= 12 and p2 > 12 -> Unambiguously MM-DD-YYYY
    if (p1 <= 12 && p2 > 12) {
      const month = p1;
      const day = p2;

      if (!isValidCalendarDate(year, month, day)) {
        const maxDays = getDaysInMonth(year, month);
        return {
          isValid: false,
          isEmpty: false,
          isAmbiguous: false,
          original: rawStr,
          error: `Invalid calendar date: ${MONTH_NAMES[month - 1]} ${year} does not have ${day} days (maximum is ${maxDays}).`,
          suggestion: 'Check the day value.',
        };
      }

      const normalized = formatYMD(year, month, day);
      return {
        isValid: true,
        isEmpty: false,
        isAmbiguous: false,
        original: rawStr,
        normalized,
        dateObj: new Date(`${normalized}T00:00:00.000Z`),
        interpretedFormat: 'MM/DD/YYYY (Unambiguous)',
      };
    }

    // Case 5c: Both p1 > 12 and p2 > 12 -> Impossible date
    if (p1 > 12 && p2 > 12) {
      return {
        isValid: false,
        isEmpty: false,
        isAmbiguous: false,
        original: rawStr,
        error: `Invalid date format: Neither "${p1}" nor "${p2}" can be a valid month (1-12).`,
        suggestion: 'Expected DD/MM/YYYY or MM/DD/YYYY.',
      };
    }

    // Case 5d: Both p1 <= 12 and p2 <= 12 -> AMBIGUOUS! (e.g. 04/05/2025)
    let day: number;
    let month: number;
    let formatLabel: string;

    if (convention === 'MDY') {
      month = p1;
      day = p2;
      formatLabel = 'MM/DD/YYYY (Convention: US)';
    } else {
      // Default to DMY (International / Indian / European standard)
      day = p1;
      month = p2;
      formatLabel = 'DD/MM/YYYY (Convention: International)';
    }

    if (!isValidCalendarDate(year, month, day)) {
      return {
        isValid: false,
        isEmpty: false,
        isAmbiguous: true,
        original: rawStr,
        error: `Invalid calendar date under ${convention} convention: ${year}-${month}-${day}.`,
        suggestion: 'Try switching the date convention or verify the day/month.',
      };
    }

    const normalized = formatYMD(year, month, day);
    return {
      isValid: true,
      isEmpty: false,
      // If p1 === p2 (e.g. 05-05-2025), day and month are identical so interpretation does not change
      isAmbiguous: p1 !== p2,
      original: rawStr,
      normalized,
      dateObj: new Date(`${normalized}T00:00:00.000Z`),
      interpretedFormat: formatLabel,
    };
  }

  // 6. If none of the patterns matched, reject strictly without loose guessing
  return {
    isValid: false,
    isEmpty: false,
    isAmbiguous: false,
    original: rawStr,
    error: `Unsupported date format "${rawStr}".`,
    suggestion: 'Supported formats: YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, DD-MM-YYYY, MM-DD-YYYY, or Excel date serial.',
  };
}

/**
 * Normalizes all date fields in a patent record according to the chosen convention.
 * Returns { doc, errors }
 */
export function normalizePatentRecordDates(
  record: Record<string, any>,
  convention: DateConvention = 'DMY'
): {
  normalizedRecord: Record<string, any>;
  errors: Array<{ field: string; value: string; error: string; suggestion: string }>;
  ambiguousFields: string[];
} {
  const dateFields = ['publicationDate', 'applicationDate', 'earliestPriorityDate'];
  const errors: Array<{ field: string; value: string; error: string; suggestion: string }> = [];
  const ambiguousFields: string[] = [];
  const normalizedRecord = { ...record };

  for (const field of dateFields) {
    const rawVal = record[field];
    if (rawVal === undefined || rawVal === null || rawVal === '') {
      continue;
    }

    const result = parseAndNormalizeDate(rawVal, convention);
    if (!result.isValid) {
      errors.push({
        field,
        value: String(rawVal),
        error: result.error || 'Invalid date value',
        suggestion: result.suggestion || 'Use YYYY-MM-DD or DD/MM/YYYY',
      });
    } else if (result.normalized) {
      // Store normalized YYYY-MM-DD string or Date object
      normalizedRecord[field] = result.normalized;
      if (result.isAmbiguous) {
        ambiguousFields.push(field);
      }
    }
  }

  return { normalizedRecord, errors, ambiguousFields };
}
