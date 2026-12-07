const ISO_DATETIME_WITH_TZ_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const ISO_DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

export type EventLifecycleState = 'cancelled' | 'postponed' | 'upcoming' | 'ongoing' | 'ended';

export interface EventDateInput {
  start_date: string;
  end_date: string;
  start_at?: string | null;
  end_at?: string | null;
  status: 'scheduled' | 'postponed' | 'cancelled' | 'completed';
}

export function isIsoDateTimeWithTimezone(value: string): boolean {
  if (!ISO_DATETIME_WITH_TZ_RE.test(value)) return false;
  return !Number.isNaN(Date.parse(value));
}

export function isIsoDateOnly(value: string): boolean {
  if (!ISO_DATE_ONLY_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Parse an ISO 8601 datetime with explicit timezone into a UTC instant (Date).
 */
export function parseIsoInstant(value: string): Date {
  if (!isIsoDateTimeWithTimezone(value)) {
    throw new Error(`Invalid ISO 8601 datetime with timezone: "${value}"`);
  }
  return new Date(value);
}

/**
 * Convert a YYYY-MM-DD date string to JST midnight (00:00:00+09:00) as a UTC instant.
 */
export function jstStartOfDay(dateStr: string): Date {
  if (!isIsoDateOnly(dateStr)) {
    throw new Error(`Invalid YYYY-MM-DD date string: "${dateStr}"`);
  }
  return new Date(`${dateStr}T00:00:00+09:00`);
}

/**
 * Convert a YYYY-MM-DD date string to the NEXT day's JST midnight (00:00:00+09:00).
 * Used as the internal listing exclusion boundary when event end_at is null (never fabricating 18:00).
 */
export function jstNextDayStart(dateStr: string): Date {
  const start = jstStartOfDay(dateStr);
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

/**
 * Format a UTC instant as JST "YYYY.MM.DD" (DESIGN_SYSTEM.md §6 date format).
 */
export function formatJstDate(input: Date | string): string {
  const date = typeof input === 'string' ? parseIsoInstant(input) : input;
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

/**
 * Format a UTC instant as JST "YYYY.MM.DD HH:mm JST".
 */
export function formatJstDateTime(input: Date | string): string {
  const date = typeof input === 'string' ? parseIsoInstant(input) : input;
  const jst = new Date(date.getTime() + JST_OFFSET_MS);
  const y = jst.getUTCFullYear();
  const m = String(jst.getUTCMonth() + 1).padStart(2, '0');
  const d = String(jst.getUTCDate()).padStart(2, '0');
  const hh = String(jst.getUTCHours()).padStart(2, '0');
  const mm = String(jst.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm} JST`;
}

/**
 * Inclusive start, exclusive end: startsAt <= now < expiresAt.
 * Open bounds (null/undefined) are treated as unbounded on that side.
 */
export function isWithinWindow(
  now: Date,
  startsAt?: string | Date | null,
  expiresAt?: string | Date | null,
): boolean {
  const nowMs = now.getTime();
  if (startsAt !== null && startsAt !== undefined) {
    const startMs = typeof startsAt === 'string' ? parseIsoInstant(startsAt).getTime() : startsAt.getTime();
    if (nowMs < startMs) return false;
  }
  if (expiresAt !== null && expiresAt !== undefined) {
    const endMs = typeof expiresAt === 'string' ? parseIsoInstant(expiresAt).getTime() : expiresAt.getTime();
    if (nowMs >= endMs) return false;
  }
  return true;
}

export function getEffectiveEventBounds(event: EventDateInput): {
  effectiveStartAt: Date;
  effectiveEndAt: Date;
} {
  const effectiveStartAt = event.start_at
    ? parseIsoInstant(event.start_at)
    : jstStartOfDay(event.start_date);
  const effectiveEndAt = event.end_at
    ? parseIsoInstant(event.end_at)
    : jstNextDayStart(event.end_date);
  return { effectiveStartAt, effectiveEndAt };
}

/**
 * Evaluate exhibition lifecycle state with injectable `now`.
 * MASTER_SPEC §5:
 * - end_at > now (or next day 00:00 JST when end_at is null) & scheduled => upcoming or ongoing
 * - Future events are included in scheduled listings (distinguished from ongoing)
 */
export function evaluateEventState(
  event: EventDateInput,
  now: Date = new Date(),
): {
  state: EventLifecycleState;
  showInActiveListing: boolean;
  effectiveStartAt: Date;
  effectiveEndAt: Date;
} {
  const { effectiveStartAt, effectiveEndAt } = getEffectiveEventBounds(event);
  if (event.status === 'cancelled') {
    return { state: 'cancelled', showInActiveListing: false, effectiveStartAt, effectiveEndAt };
  }
  if (event.status === 'postponed') {
    return { state: 'postponed', showInActiveListing: false, effectiveStartAt, effectiveEndAt };
  }
  if (event.status === 'completed' || now.getTime() >= effectiveEndAt.getTime()) {
    return { state: 'ended', showInActiveListing: false, effectiveStartAt, effectiveEndAt };
  }
  if (now.getTime() < effectiveStartAt.getTime()) {
    return { state: 'upcoming', showInActiveListing: true, effectiveStartAt, effectiveEndAt };
  }
  return { state: 'ongoing', showInActiveListing: true, effectiveStartAt, effectiveEndAt };
}
