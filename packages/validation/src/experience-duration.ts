export interface ExperienceDateRange {
  readonly startDate?: string | null;
  readonly endDate?: string | null;
  readonly isCurrent?: boolean | null;
}

export interface DurationParts {
  readonly totalMonths: number;
  readonly years: number;
  readonly months: number;
}

export interface DurationFormatterCallbacks {
  readonly year: (count: number) => string;
  readonly month: (count: number) => string;
}

const IST_MONTH_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
});

const MONTH_DATE_RE = /^(\d{4})-(\d{2})(?:-\d{2})?$/;

/**
 * Returns the current monotonic month index (year * 12 + month0) in Asia/Kolkata (IST)
 * so SSR (UTC) and browser (IST) never disagree during the first 5.5 hours of a month.
 */
export function getIstMonthIndex(now: Date = new Date()): number {
  const parts = IST_MONTH_FORMATTER.formatToParts(now);
  const yearPart = parts.find((p) => p.type === 'year')?.value;
  const monthPart = parts.find((p) => p.type === 'month')?.value;
  const year = yearPart ? Number.parseInt(yearPart, 10) : now.getUTCFullYear();
  const month = monthPart ? Number.parseInt(monthPart, 10) : now.getUTCMonth() + 1;
  return year * 12 + (month - 1);
}

/**
 * Parses YYYY-MM or YYYY-MM-DD into a monotonic month index (year * 12 + month0).
 * Rejects bare YYYY (month unknown), invalid months (00, 13+), and malformed strings.
 */
export function parseMonthIndex(value?: string | null): number | null {
  if (!value) return null;
  const trimmed = value.trim();
  const match = MONTH_DATE_RE.exec(trimmed);
  if (!match) return null;
  const year = Number.parseInt(match[1] ?? '', 10);
  const month = Number.parseInt(match[2] ?? '', 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return null;
  if (year < 1900 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  return year * 12 + (month - 1);
}

function toDurationParts(totalMonths: number): DurationParts | null {
  if (!Number.isFinite(totalMonths) || totalMonths <= 0) return null;
  const whole = Math.floor(totalMonths);
  return {
    totalMonths: whole,
    years: Math.floor(whole / 12),
    months: whole % 12,
  };
}

/**
 * Resolves a single experience entry into an inclusive [start, end] month interval
 * anchored to the current calendar month in Asia/Kolkata (IST).
 *
 * Rules:
 * - `isCurrent: true` always wins over any stale `endDate` and uses current IST month.
 * - `isCurrent` falsy with no valid `endDate` returns null.
 * - Future `endDate` is clamped to the current IST month.
 * - Future `startDate` or `end < start` returns null.
 */
export function resolveRoleRange(
  entry: ExperienceDateRange,
  now: Date = new Date(),
): { start: number; end: number } | null {
  const start = parseMonthIndex(entry.startDate);
  if (start === null) return null;

  const currentMonth = getIstMonthIndex(now);
  if (start > currentMonth) return null;

  let end: number | null;
  if (entry.isCurrent) {
    end = currentMonth;
  } else {
    const parsedEnd = parseMonthIndex(entry.endDate);
    if (parsedEnd === null) return null;
    end = Math.min(parsedEnd, currentMonth);
  }

  if (end < start) return null;
  return { start, end };
}

/**
 * Calculates inclusive duration (years + months) for a single role.
 */
export function calculateRoleDuration(
  entry: ExperienceDateRange,
  now: Date = new Date(),
): DurationParts | null {
  const range = resolveRoleRange(entry, now);
  if (!range) return null;
  return toDurationParts(range.end - range.start + 1);
}

/**
 * Merges overlapping month intervals across all valid entries and sums total inclusive months
 * so concurrent roles are never double-counted.
 */
export function calculateTotalExperience(
  entries: readonly ExperienceDateRange[] | null | undefined,
  now: Date = new Date(),
): DurationParts | null {
  if (!entries || entries.length === 0) return null;

  const ranges: Array<{ start: number; end: number }> = [];
  for (const entry of entries) {
    const resolved = resolveRoleRange(entry, now);
    if (resolved) ranges.push(resolved);
  }
  if (ranges.length === 0) return null;

  ranges.sort((a, b) => (a.start !== b.start ? a.start - b.start : a.end - b.end));

  const merged: Array<{ start: number; end: number }> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      if (range.end > last.end) last.end = range.end;
    } else {
      merged.push({ start: range.start, end: range.end });
    }
  }

  let totalMonths = 0;
  for (const interval of merged) {
    totalMonths += interval.end - interval.start + 1;
  }

  return toDurationParts(totalMonths);
}

/**
 * Formats DurationParts using caller-provided ICU plural callbacks (e.g. next-intl).
 */
export function formatDurationWithTranslator(
  duration: DurationParts | null,
  format: DurationFormatterCallbacks,
): string {
  if (!duration || duration.totalMonths <= 0) return '';
  const parts: string[] = [];
  if (duration.years > 0) parts.push(format.year(duration.years));
  if (duration.months > 0) parts.push(format.month(duration.months));
  return parts.join(' ');
}
