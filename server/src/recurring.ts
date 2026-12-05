import { withTransaction } from './db/pool.js';
import type { ChargeFrequency } from './types.js';

// Recurring schedules materialize into ordinary charges. Dates are handled as
// 'YYYY-MM-DD' strings (the pg date parser keeps them that way), and
// day_of_month is capped at 28, so stepping a month never overflows.

const STEP_MONTHS: Record<ChargeFrequency, number> = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

function ymd(iso: string): [number, number, number] {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return [y, m, d];
}

/** The given day in the month `months` after the month of `iso`. */
export function addMonths(iso: string, months: number, dayOfMonth: number): string {
  const [y, m] = ymd(iso);
  const index = y * 12 + (m - 1) + months;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}-${pad(dayOfMonth)}`;
}

/** First date on or after `start` that falls on `dayOfMonth`. */
export function firstOccurrence(start: string, dayOfMonth: number): string {
  const [, , d] = ymd(start);
  return addMonths(start, d <= dayOfMonth ? 0 : 1, dayOfMonth);
}

/** Default schedule day: the start date's day, clamped to 1-28. */
export function defaultDayOfMonth(start: string): number {
  return Math.min(ymd(start)[2], 28);
}

export function nextOccurrence(
  iso: string,
  frequency: ChargeFrequency,
  dayOfMonth: number
): string {
  return addMonths(iso, STEP_MONTHS[frequency], dayOfMonth);
}

// Safety valve against a runaway loop (e.g. a start date decades ago).
const MAX_PER_SCHEDULE = 240;

/**
 * Create a charge for every due occurrence of every active schedule (next_date
 * on or before today, and on or before end_date if set), then advance
 * next_date. Idempotent: the (recurring_charge_id, charge_date) unique key
 * plus ON CONFLICT DO NOTHING means a re-run never double-bills. Generated
 * charges copy the schedule's amount as an estimate (amount_confirmed=false).
 * Returns the number of charges created.
 */
export async function materializeRecurringCharges(): Promise<number> {
  return withTransaction(async (tx) => {
    const { rows } = await tx.query<{ today: string }>(
      'SELECT CURRENT_DATE AS today'
    );
    const today = rows[0].today;

    const due = await tx.query(
      `SELECT * FROM recurring_charges
       WHERE active AND next_date <= CURRENT_DATE
         AND (end_date IS NULL OR next_date <= end_date)
       ORDER BY id
       FOR UPDATE`
    );

    let created = 0;
    for (const s of due.rows) {
      let next: string = s.next_date;
      for (let i = 0; i < MAX_PER_SCHEDULE; i++) {
        if (next > today || (s.end_date && next > s.end_date)) break;
        const inserted = await tx.query(
          `INSERT INTO charges
             (client_id, project_id, description, category, charge_date,
              quantity, unit_amount, recurring_charge_id, amount_confirmed)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false)
           ON CONFLICT (recurring_charge_id, charge_date) DO NOTHING`,
          [
            s.client_id,
            s.project_id,
            s.description,
            s.category,
            next,
            s.quantity,
            s.unit_amount,
            s.id,
          ]
        );
        created += inserted.rowCount ?? 0;
        next = nextOccurrence(next, s.frequency, s.day_of_month);
      }
      await tx.query('UPDATE recurring_charges SET next_date = $2 WHERE id = $1', [
        s.id,
        next,
      ]);
    }
    return created;
  });
}

const HOUR = 60 * 60 * 1000;

/** Run once now, then hourly. Failures are logged, never fatal. */
export function scheduleRecurringCharges(): void {
  const run = () =>
    materializeRecurringCharges()
      .then((n) => {
        if (n > 0) console.log(`recurring charges: generated ${n}`);
      })
      .catch((err) => console.error('recurring charges failed:', err));
  void run();
  setInterval(run, HOUR).unref();
}
