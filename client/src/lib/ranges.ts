// Date-range presets for filtering entries. All ranges are in local time and
// half-open: [from, to). Weeks start on Monday, matching the Timer page.

import { toDateInput } from './format';

export const RANGE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This week' },
  { key: 'lastweek', label: 'Last week' },
  { key: 'month', label: 'This month' },
  { key: 'lastmonth', label: 'Last month' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom…' },
] as const;

export type RangeKey = (typeof RANGE_PRESETS)[number]['key'];

export const isRangeKey = (v: string | null): v is RangeKey =>
  RANGE_PRESETS.some((p) => p.key === v);

const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** 'YYYY-MM-DD' → local midnight. */
const parseDay = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export interface DateRange {
  from?: Date;
  /** exclusive */
  to?: Date;
}

/**
 * Resolve a preset (or custom inclusive 'YYYY-MM-DD' bounds) to a range.
 * Custom bounds may be empty, meaning open-ended on that side.
 */
export function resolveRange(
  key: RangeKey,
  custom: { from?: string; to?: string } = {},
  now = new Date()
): DateRange {
  const today = day0(now);
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  switch (key) {
    case 'today':
      return { from: today, to: addDays(today, 1) };
    case 'week':
      return { from: monday, to: addDays(monday, 7) };
    case 'lastweek':
      return { from: addDays(monday, -7), to: monday };
    case 'month':
      return {
        from: new Date(today.getFullYear(), today.getMonth(), 1),
        to: new Date(today.getFullYear(), today.getMonth() + 1, 1),
      };
    case 'lastmonth':
      return {
        from: new Date(today.getFullYear(), today.getMonth() - 1, 1),
        to: new Date(today.getFullYear(), today.getMonth(), 1),
      };
    case 'year':
      return {
        from: new Date(today.getFullYear(), 0, 1),
        to: new Date(today.getFullYear() + 1, 0, 1),
      };
    case 'custom':
      return {
        from: custom.from ? parseDay(custom.from) : undefined,
        to: custom.to ? addDays(parseDay(custom.to), 1) : undefined,
      };
    case 'all':
    default:
      return {};
  }
}

/** Human label like "Mar 3 – Mar 9, 2025" for the resolved range. */
export function describeRange(r: DateRange): string {
  const fmt = (d: Date) =>
    d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  if (!r.from && !r.to) return 'All time';
  const last = r.to ? addDays(r.to, -1) : undefined;
  if (r.from && last && toDateInput(r.from) === toDateInput(last)) return fmt(r.from);
  return `${r.from ? fmt(r.from) : 'Beginning'} – ${last ? fmt(last) : 'now'}`;
}
