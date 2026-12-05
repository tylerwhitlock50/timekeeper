import { Router } from 'express';
import { pool } from '../db/pool.js';
import {
  clientCreate,
  clientPatch,
  projectCreate,
  projectPatch,
  parse,
  idParam,
  HttpError,
  budgetStatusQuery,
} from '../validation.js';
import { ENTRY_HOURS_SQL } from '../entry-sql.js';
import type { BudgetKind, BudgetState, ClientBudgetStatus } from '../types.js';

export const clientsRouter = Router();
export const projectsRouter = Router();

/* ---- monthly budgets ---- */

// $1 = 'YYYY-MM' or null (current month), $2 = IANA zone or null (session zone).
// Month boundaries are computed as local midnights in that zone. Entries count
// toward the month they started in. Completed entries use the shared hours
// expression; a running timer contributes its elapsed time so far.
const BUDGET_STATUS_SQL = `
  WITH z AS (
    SELECT COALESCE($2::text, current_setting('TimeZone')) AS tz
  ), m AS (
    SELECT tz, COALESCE(
      to_date($1::text || '-01', 'YYYY-MM-DD')::timestamp,
      date_trunc('month', now() AT TIME ZONE tz)
    ) AS local0
    FROM z
  ), b AS (
    SELECT local0,
           local0 AT TIME ZONE tz AS m0,
           (local0 + interval '1 month') AT TIME ZONE tz AS m1
    FROM m
  )
  SELECT
    c.id AS client_id,
    c.name AS client_name,
    to_char(b.local0, 'YYYY-MM') AS month,
    COALESCE(c.budget_kind, 'cap') AS budget_kind,
    c.monthly_hours_budget AS budget_hours,
    COALESCE((
      SELECT sum(CASE
        WHEN te.ended_at IS NULL
          THEN round(extract(epoch FROM now() - te.started_at)::numeric / 3600, 2)
        ELSE ${ENTRY_HOURS_SQL}
      END)
      FROM time_entries te
      WHERE te.client_id = c.id AND te.started_at >= b.m0 AND te.started_at < b.m1
    ), 0) AS used_hours,
    LEAST(1, GREATEST(0,
      extract(epoch FROM now() - b.m0) / extract(epoch FROM b.m1 - b.m0)
    ))::float8 AS month_elapsed
  FROM clients c CROSS JOIN b
  WHERE NOT c.archived AND c.monthly_hours_budget IS NOT NULL
  ORDER BY c.name
`;

interface BudgetRow {
  client_id: number;
  client_name: string;
  month: string;
  budget_kind: BudgetKind;
  budget_hours: number;
  used_hours: number;
  month_elapsed: number;
}

const WARN_PERCENT = 80;
// A retainer is "under pace" when it trails the straight-line target by more
// than 10% and by at least an hour (so day one of the month isn't flagged).
const PACE_TOLERANCE = 0.9;

function toBudgetStatus(r: BudgetRow): ClientBudgetStatus {
  const percent = Math.round((r.used_hours / r.budget_hours) * 1000) / 10;
  const projected =
    r.month_elapsed > 0 ? Math.round((r.used_hours / r.month_elapsed) * 100) / 100 : r.used_hours;
  const expectedSoFar = r.budget_hours * r.month_elapsed;

  let state: BudgetState = 'ok';
  if (r.used_hours > r.budget_hours) state = 'over';
  else if (percent >= WARN_PERCENT) state = 'warning';
  else if (
    r.budget_kind === 'retainer' &&
    r.used_hours < expectedSoFar * PACE_TOLERANCE &&
    expectedSoFar - r.used_hours >= 1
  )
    state = 'under-pace';

  return {
    ...r,
    month_elapsed: Math.round(r.month_elapsed * 1000) / 1000,
    percent,
    projected_hours: projected,
    state,
  };
}

clientsRouter.get('/', async (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const { rows } = await pool.query(
    `SELECT * FROM clients ${includeArchived ? '' : 'WHERE NOT archived'} ORDER BY name`
  );
  res.json(rows);
});

// Registered before any '/:id' route so 'budget-status' is never read as an id.
clientsRouter.get('/budget-status', async (req, res) => {
  const q = parse(budgetStatusQuery, req.query);
  let rows: BudgetRow[];
  try {
    ({ rows } = await pool.query<BudgetRow>(BUDGET_STATUS_SQL, [q.month ?? null, q.tz ?? null]));
  } catch (err) {
    // 22023 = invalid_parameter_value, raised for an unknown time zone name.
    if ((err as { code?: string }).code === '22023') throw new HttpError(400, 'tz: unknown time zone');
    throw err;
  }
  res.json(rows.map(toBudgetStatus));
});

clientsRouter.post('/', async (req, res) => {
  const body = parse(clientCreate, req.body);
  const budget = body.monthly_hours_budget ?? null;
  const { rows } = await pool.query(
    `INSERT INTO clients (name, contact_name, email, address, default_rate, monthly_hours_budget, budget_kind)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      body.name,
      body.contact_name ?? null,
      body.email ?? null,
      body.address ?? null,
      body.default_rate,
      budget,
      budget == null ? (body.budget_kind ?? null) : (body.budget_kind ?? 'cap'),
    ]
  );
  res.status(201).json(rows[0]);
});

clientsRouter.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const body = parse(clientPatch, req.body);
  const fields = Object.entries(body);
  if (fields.length === 0) throw new HttpError(400, 'no fields to update');
  const sets = fields.map(([key], i) => `${key} = $${i + 2}`).join(', ');
  const { rows } = await pool.query(
    `UPDATE clients SET ${sets} WHERE id = $1 RETURNING *`,
    [id, ...fields.map(([, v]) => v)]
  );
  if (!rows[0]) throw new HttpError(404, 'client not found');
  res.json(rows[0]);
});

projectsRouter.get('/', async (req, res) => {
  const clientId = req.query.client_id ? Number(req.query.client_id) : null;
  const { rows } = await pool.query(
    `SELECT * FROM projects WHERE ($1::int IS NULL OR client_id = $1) ORDER BY name`,
    [clientId]
  );
  res.json(rows);
});

projectsRouter.post('/', async (req, res) => {
  const body = parse(projectCreate, req.body);
  const { rows } = await pool.query(
    `INSERT INTO projects (client_id, name) VALUES ($1, $2) RETURNING *`,
    [body.client_id, body.name]
  );
  res.status(201).json(rows[0]);
});

projectsRouter.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const body = parse(projectPatch, req.body);
  const fields = Object.entries(body);
  if (fields.length === 0) throw new HttpError(400, 'no fields to update');
  const sets = fields.map(([key], i) => `${key} = $${i + 2}`).join(', ');
  const { rows } = await pool.query(
    `UPDATE projects SET ${sets} WHERE id = $1 RETURNING *`,
    [id, ...fields.map(([, v]) => v)]
  );
  if (!rows[0]) throw new HttpError(404, 'project not found');
  res.json(rows[0]);
});
