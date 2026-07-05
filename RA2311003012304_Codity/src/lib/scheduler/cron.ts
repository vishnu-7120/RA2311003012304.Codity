/**
 * Cron expression parser and next-run calculator.
 * Supports standard 5-field cron: minute hour day-of-month month day-of-week.
 * Handles DST via the Intl API (timezone-aware).
 */
import { CronTime, sendAt, validateCronExpression } from 'cron';
import { DateTime } from 'luxon';

/** Parse and validate a cron expression. Throws on invalid. */
export function parseCron(expr: string): { pattern: string } {
  if (!validateCronExpression(expr)) {
    throw new Error(`Invalid cron expression: ${expr}`);
  }
  return { pattern: expr };
}

/**
 * Calculate the next N run times after `from` for a cron expression in `tz`.
 */
export function nextRuns(expr: string, from: Date, count: number, tz: string = 'UTC'): Date[] {
  const runs: Date[] = [];
  let currentFrom = from;
  for (let i = 0; i < count; i++) {
    try {
      const cronTime = new CronTime(expr, tz);
      // sendAt returns the next DateTime after the current time
      // We use a different approach: compute next by iterating
      const dt = DateTime.fromJSDate(currentFrom).setZone(tz);
      const next = computeNextRun(expr, dt, tz);
      if (!next) break;
      runs.push(next.toJSDate());
      currentFrom = next.toJSDate();
    } catch (err) {
      throw new Error(`Failed to compute next run for "${expr}": ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return runs;
}

/**
 * Compute the next run time for a cron expression after the given DateTime.
 * Uses a brute-force scan over each minute up to 366 days.
 */
function computeNextRun(expr: string, from: DateTime, tz: string): DateTime | null {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) throw new Error(`Cron expression must have 5 fields: ${expr}`);
  const [minute, hour, dom, month, dow] = parts;

  // Start from the next minute
  let cursor = from.plus({ minutes: 1 }).set({ second: 0, millisecond: 0 });
  const maxIterations = 60 * 24 * 366; // up to 1 year

  for (let i = 0; i < maxIterations; i++) {
    if (matchesField(cursor.minute, minute, 0, 59) &&
        matchesField(cursor.hour, hour, 0, 23) &&
        matchesField(cursor.day, dom, 1, 31) &&
        matchesField(cursor.month, month, 1, 12) &&
        matchesField(cursor.weekday, dow, 0, 7)) {
      // For dow, 0 and 7 both mean Sunday — convert 7 to 0
      return cursor;
    }
    cursor = cursor.plus({ minutes: 1 });
  }
  return null;
}

function matchesField(value: number, pattern: string, min: number, max: number): boolean {
  // Handle * (wildcard)
  if (pattern === '*') return true;

  // Handle comma-separated values
  for (const part of pattern.split(',')) {
    if (matchPart(value, part, min, max)) return true;
  }
  return false;
}

function matchPart(value: number, part: string, min: number, max: number): boolean {
  // Handle step (e.g., */5, 0-30/5)
  if (part.includes('/')) {
    const [range, stepStr] = part.split('/');
    const step = parseInt(stepStr, 10);
    if (isNaN(step) || step <= 0) return false;

    let start: number, end: number;
    if (range === '*') {
      start = min;
      end = max;
    } else if (range.includes('-')) {
      const [s, e] = range.split('-');
      start = parseInt(s, 10);
      end = parseInt(e, 10);
    } else {
      start = parseInt(range, 10);
      end = max;
    }
    if (isNaN(start) || isNaN(end)) return false;
    if (value >= start && value <= end && (value - start) % step === 0) return true;
    return false;
  }

  // Handle range (e.g., 1-5)
  if (part.includes('-')) {
    const [s, e] = part.split('-');
    const start = parseInt(s, 10);
    const end = parseInt(e, 10);
    if (isNaN(start) || isNaN(end)) return false;
    return value >= start && value <= end;
  }

  // Handle single value
  const v = parseInt(part, 10);
  if (isNaN(v)) return false;
  // For dow, 0 and 7 both mean Sunday
  if (max === 7 && v === 7) return value === 0;
  return value === v;
}

/** Compute the next run for an interval-based schedule (intervalMs). */
export function nextIntervalRun(intervalMs: number, from: Date = new Date()): Date {
  return new Date(from.getTime() + intervalMs);
}
