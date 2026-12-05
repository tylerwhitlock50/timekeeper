import { Router } from 'express';
import { pool } from '../db/pool.js';
import { ENTRY_AMOUNT_SQL, ENTRY_HOURS_SQL } from '../entry-sql.js';
import { reportFilters, parse, HttpError } from '../validation.js';
import type { ReportSummary, ReportTotals } from '../types.js';

export const reportsRouter = Router();

// Max buckets in the by_period series (e.g. ~7.5 years of weeks).
const MAX_PERIODS = 400;
const DEFAULT_TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Completed entries only (running timers have no hours yet). $1 = from,
// $2 = to (exclusive), $3 = optional client filter.
const RANGE_WHERE = `
  te.ended_at IS NOT NULL
  AND te.started_at >= $1 AND te.started_at < $2
  AND ($3::int IS NULL OR te.client_id = $3)
`;

// Per-entry hours/amount computed once, then aggregated, so report totals
// agree with the entries list and invoices (same 2dp rounding per entry).
const RANGED = `
  WITH ranged AS (
    SELECT te.*, ${ENTRY_HOURS_SQL} AS hours, ${ENTRY_AMOUNT_SQL} AS amount
    FROM time_entries te
    WHERE ${RANGE_WHERE}
  )
`;

async function totalsFor(from: Date, to: Date, clientId: number | null): Promise<ReportTotals> {
  const { rows } = await pool.query(
    `${RANGED}
     SELECT
       COALESCE(sum(hours), 0) AS hours,
       COALESCE(sum(amount), 0) AS amount,
       COALESCE(sum(amount) FILTER (WHERE invoice_id IS NOT NULL), 0) AS billed,
       COALESCE(sum(amount) FILTER (WHERE invoice_id IS NULL), 0) AS unbilled,
       CASE WHEN sum(hours) > 0 THEN round(sum(amount) / sum(hours), 2) ELSE NULL END AS effective_rate,
       count(*)::int AS entry_count,
       count(DISTINCT client_id)::int AS client_count
     FROM ranged`,
    [from, to, clientId]
  );
  return rows[0];
}

reportsRouter.get('/summary', async (req, res) => {
  const f = parse(reportFilters, req.query);
  const to = f.to ?? new Date();
  const from =
    f.from ?? new Date(to.getFullYear() - 1, to.getMonth(), to.getDate());
  if (from >= to) throw new HttpError(400, 'from must be before to');
  // Cheap pre-check so absurd ranges never reach generate_series.
  if (to.getTime() - from.getTime() > 20 * 366 * 86_400_000) {
    throw new HttpError(400, 'range too long (max 20 years)');
  }
  const tz = f.tz ?? DEFAULT_TZ;
  if (!validTimeZone(tz)) throw new HttpError(400, 'tz: unknown time zone');
  const clientId = f.client_id ?? null;
  const group = f.group;
  const params = [from, to, clientId];

  // Bucket boundaries are computed in the caller's time zone so "March" or
  // "Monday" means local March/Monday, not UTC.
  // `group` is a zod enum, so interpolating it is safe.
  const series = (fromP: string, toP: string, tzP: string) =>
    `generate_series(
       date_trunc('${group}', ${fromP}::timestamptz AT TIME ZONE ${tzP}::text),
       date_trunc('${group}', (${toP}::timestamptz - interval '1 microsecond') AT TIME ZONE ${tzP}::text),
       interval '1 ${group}')`;
  const { rows: countRows } = await pool.query(
    `SELECT count(*)::int AS n FROM ${series('$1', '$2', '$3')}`,
    [from, to, tz]
  );
  if (countRows[0].n > MAX_PERIODS) {
    throw new HttpError(400, `range too long for group=${group} (max ${MAX_PERIODS} periods)`);
  }

  // Previous window of the same length, for period-over-period deltas.
  const prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));

  const [totals, previous, byClient, byProject, byPeriod, byWeekday] = await Promise.all([
    totalsFor(from, to, clientId),
    totalsFor(prevFrom, from, clientId),
    pool.query(
      `${RANGED}
       SELECT
         r.client_id, c.name AS client_name,
         sum(r.hours) AS hours,
         sum(r.amount) AS amount,
         COALESCE(sum(r.amount) FILTER (WHERE r.invoice_id IS NOT NULL), 0) AS billed,
         COALESCE(sum(r.amount) FILTER (WHERE r.invoice_id IS NULL), 0) AS unbilled,
         count(*)::int AS entry_count,
         CASE WHEN sum(sum(r.hours)) OVER () > 0
           THEN round(sum(r.hours) / sum(sum(r.hours)) OVER (), 4)
           ELSE 0 END AS share
       FROM ranged r
       JOIN clients c ON c.id = r.client_id
       GROUP BY r.client_id, c.name
       ORDER BY amount DESC, hours DESC, c.name`,
      params
    ),
    pool.query(
      `${RANGED}
       SELECT
         r.project_id, p.name AS project_name,
         r.client_id, c.name AS client_name,
         sum(r.hours) AS hours,
         sum(r.amount) AS amount,
         count(*)::int AS entry_count,
         CASE WHEN sum(sum(r.hours)) OVER () > 0
           THEN round(sum(r.hours) / sum(sum(r.hours)) OVER (), 4)
           ELSE 0 END AS share
       FROM ranged r
       JOIN clients c ON c.id = r.client_id
       LEFT JOIN projects p ON p.id = r.project_id
       GROUP BY r.project_id, p.name, r.client_id, c.name
       ORDER BY hours DESC, amount DESC, c.name, p.name NULLS LAST
       LIMIT $4`,
      [...params, f.limit]
    ),
    pool.query(
      `${RANGED}
       SELECT
         to_char(s.period, 'YYYY-MM-DD') AS period_start,
         COALESCE(sum(r.hours), 0) AS hours,
         COALESCE(sum(r.amount), 0) AS amount,
         COALESCE(sum(r.amount) FILTER (WHERE r.invoice_id IS NOT NULL), 0) AS billed
       FROM ${series('$1', '$2', '$4')} AS s(period)
       LEFT JOIN ranged r
         ON date_trunc('${group}', r.started_at AT TIME ZONE $4::text) = s.period
       GROUP BY s.period
       ORDER BY s.period`,
      [...params, tz]
    ),
    pool.query(
      `${RANGED}
       SELECT
         d.dow AS weekday,
         COALESCE(sum(r.hours), 0) AS hours,
         COALESCE(sum(r.amount), 0) AS amount
       FROM generate_series(1, 7) AS d(dow)
       LEFT JOIN ranged r
         ON extract(isodow FROM r.started_at AT TIME ZONE $4::text)::int = d.dow
       GROUP BY d.dow
       ORDER BY d.dow`,
      [...params, tz]
    ),
  ]);

  const summary: ReportSummary = {
    range: {
      from: from.toISOString(),
      to: to.toISOString(),
      group,
      tz,
      client_id: clientId,
    },
    totals,
    previous,
    by_client: byClient.rows,
    by_project: byProject.rows,
    by_period: byPeriod.rows,
    by_weekday: byWeekday.rows,
  };
  res.json(summary);
});
