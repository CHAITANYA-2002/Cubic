// Date helpers for reports. All dates are ISO "YYYY-MM-DD" strings handled in UTC, so a day is
// always 24 hours and nothing depends on the server's timezone.

const DAY_MS = 86_400_000;

const toMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number) => fromMs(toMs(iso) + days * DAY_MS);

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY_MS);

/** Same day of month `months` later, clamped to the month's last day (31 Jan + 1 = 28/29 Feb). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

/** Last calendar day of the month that `iso` falls in. */
export function monthEnd(iso: string): string {
  const [y, m] = iso.slice(0, 7).split("-").map(Number);
  return fromMs(Date.UTC(y, m, 0));
}

/** Monday of the ISO week containing `iso`. */
export function weekStart(iso: string): string {
  const weekday = new Date(toMs(iso)).getUTCDay();
  return addDays(iso, -((weekday + 6) % 7));
}

/** True when the date part of `value` is within [from, to], both inclusive. Blank is never inside. */
export const inRange = (value: string, from: string, to: string) => {
  if (!value) return false;
  const day = value.slice(0, 10);
  return day >= from && day <= to;
};

/** Indian financial year label for a date: 2026-04-01 .. 2027-03-31 → "26-27". */
export function fyOf(iso: string): string {
  const year = Number(iso.slice(0, 4));
  const start = Number(iso.slice(5, 7)) >= 4 ? year : year - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export const FY_PATTERN = /^\d{2}-\d{2}$/;

/** "26-27" → 2026-04-01 .. 2027-03-31 and its twelve "YYYY-MM" months, April first. */
export function fyBounds(fy: string): { from: string; to: string; months: string[] } {
  const start = 2000 + Number(fy.slice(0, 2));
  const from = `${start}-04-01`;
  const months = Array.from({ length: 12 }, (_, i) => addMonths(from, i).slice(0, 7));
  return { from, to: `${start + 1}-03-31`, months };
}

/** Indian FY quarter (Q1 = Apr–Jun) of a date: "FY26-27-Q3". */
export function quarterOf(iso: string): string {
  const month = Number(iso.slice(5, 7));
  const quarter = Math.floor(((month + 8) % 12) / 3) + 1;
  return `FY${fyOf(iso)}-Q${quarter}`;
}

export const PERIOD_PATTERN = /^(\d{4}-(0[1-9]|1[0-2])|FY\d{2}-\d{2}(-Q[1-4])?)$/;

/** Bounds of a goal period: "2026-12", "FY26-27-Q3" or "FY26-27". Null when malformed. */
export function periodBounds(period: string): { from: string; to: string } | null {
  if (!PERIOD_PATTERN.test(period)) return null;
  if (!period.startsWith("FY")) return { from: `${period}-01`, to: monthEnd(`${period}-01`) };
  const fy = fyBounds(period.slice(2, 7));
  const quarter = period.length > 7 ? Number(period.slice(-1)) : 0;
  if (!quarter) return { from: fy.from, to: fy.to };
  const from = addMonths(fy.from, (quarter - 1) * 3);
  return { from, to: addDays(addMonths(from, 3), -1) };
}

/** Number of weeks (at least one) a date range spans, for per-week targets. */
export const weeksIn = (from: string, to: string) => Math.max(1, (daysBetween(from, to) + 1) / 7);
