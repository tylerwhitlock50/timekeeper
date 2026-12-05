export const fmtMoney = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

/** Whole dollars unless there are cents — used for rates and rolled-up figures. */
export const fmtMoneySmart = (n: number | null | undefined) =>
  n == null
    ? '—'
    : n.toLocaleString('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: n % 1 ? 2 : 0,
        maximumFractionDigits: 2,
      });

export const fmtHours = (h: number | null | undefined) =>
  h == null ? '—' : h.toFixed(2);

/** Parse an ISO string; bare 'YYYY-MM-DD' (a `date` column) is a local calendar day,
 *  not UTC midnight, so it doesn't render as the previous day west of UTC. */
const parseIso = (iso: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00`) : new Date(iso);

export const fmtDate = (iso: string) =>
  parseIso(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

export const fmtDateShort = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export const fmtTime = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export function fmtElapsed(ms: number): string {
  const { h, m, s } = fmtElapsedParts(ms);
  return `${h}:${m}:${s}`;
}

/** HH / MM / SS as zero-padded strings, for the big clock's split styling. */
export function fmtElapsedParts(ms: number): { h: string; m: string; s: string } {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    h: pad(Math.floor(totalSec / 3600)),
    m: pad(Math.floor((totalSec % 3600) / 60)),
    s: pad(totalSec % 60),
  };
}

/** 'YYYY-MM-DD' for a local Date (for <input type="date">). */
export function toDateInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 'HH:MM' local (for <input type="time">). */
export function toTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Combine date + time input values into an ISO timestamp (local timezone). */
export function fromInputs(date: string, time: string): string {
  return new Date(`${date}T${time}`).toISOString();
}

/** Local start-of-day ISO for "today" filters. */
export function startOfTodayIso(): string {
  return new Date(startOfTodayMs()).toISOString();
}

/** Local start-of-day in epoch ms, for client-side day bucketing. */
export function startOfTodayMs(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
