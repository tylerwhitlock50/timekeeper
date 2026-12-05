import { Router } from 'express';
import { pool } from '../db/pool.js';
import { ENTRY_SELECT } from '../entry-sql.js';
import { csvMoney, sendCsv, toCsv, zonedFormatters } from '../csv.js';
import type { TimeEntry } from '../types.js';
import {
  entryCreate,
  entryPatch,
  entryFilters,
  parse,
  idParam,
  HttpError,
} from '../validation.js';

export const entriesRouter = Router();

type EntryFilters = ReturnType<typeof entryFilters.parse>;

/** Build the WHERE clause shared by the list and the CSV export. */
function buildEntryWhere(f: EntryFilters, extra: string[] = []) {
  const where: string[] = [...extra];
  const params: unknown[] = [];
  const add = (clause: string, value: unknown) => {
    params.push(value);
    where.push(clause.replaceAll('?', `$${params.length}`));
  };
  if (f.client_id) add('te.client_id = ?', f.client_id);
  if (f.project_id) add('te.project_id = ?', f.project_id);
  if (f.from) add('te.started_at >= ?', f.from);
  if (f.to) add('te.started_at < ?', f.to);
  if (f.billed === 'true') where.push('te.invoice_id IS NOT NULL');
  if (f.billed === 'false') where.push('te.invoice_id IS NULL');
  if (f.q) add(`(te.description ILIKE ? OR c.name ILIKE ?)`, `%${escapeLike(f.q)}%`);
  return { sql: where.length ? `WHERE ${where.join(' AND ')}` : '', params };
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

entriesRouter.get('/', async (req, res) => {
  const f = parse(entryFilters, req.query);
  const { sql, params } = buildEntryWhere(f);
  const { rows } = await pool.query(
    `${ENTRY_SELECT}
     ${sql}
     ORDER BY te.started_at DESC`,
    params
  );
  res.json(rows);
});

// CSV for bookkeeping/taxes. Same filters as the list; completed entries only,
// oldest first. `tz` (IANA name) controls how dates/times are rendered.
entriesRouter.get('/export.csv', async (req, res) => {
  const f = parse(entryFilters, req.query);
  const z = zonedFormatters(req.query.tz);
  const { sql, params } = buildEntryWhere(f, ['te.ended_at IS NOT NULL']);
  const { rows } = await pool.query<TimeEntry>(
    `${ENTRY_SELECT}
     ${sql}
     ORDER BY te.started_at ASC`,
    params
  );
  const csv = toCsv(
    ['date', 'start', 'end', 'client', 'project', 'description', 'hours', 'rate', 'amount', 'billed', 'invoice_number'],
    rows.map((e) => [
      z.date(e.started_at),
      z.time(e.started_at),
      z.time(e.ended_at!),
      e.client_name,
      e.project_name,
      e.description,
      e.hours == null ? '' : Number(e.hours).toFixed(2),
      csvMoney(e.rate),
      csvMoney(e.amount),
      e.invoice_id != null ? 'yes' : 'no',
      e.invoice_number,
    ])
  );
  // `to` is exclusive, so the last day in the range is the day before it.
  const range = [
    f.from ? z.date(f.from) : 'start',
    f.to ? z.date(new Date(f.to.getTime() - 1)) : 'now',
  ].join('_to_');
  const name = f.from || f.to ? `timekeeper-entries-${range}.csv` : `timekeeper-entries-all-${z.date(new Date())}.csv`;
  sendCsv(res, name, csv);
});

entriesRouter.post('/', async (req, res) => {
  const body = parse(entryCreate, req.body);
  if (body.ended_at <= body.started_at) {
    throw new HttpError(400, 'end time must be after start time');
  }
  if (body.project_id != null) {
    const { rows } = await pool.query(
      'SELECT 1 FROM projects WHERE id = $1 AND client_id = $2',
      [body.project_id, body.client_id]
    );
    if (!rows[0]) throw new HttpError(400, 'project does not belong to that client');
  }
  const { rows } = await pool.query(
    `INSERT INTO time_entries (client_id, project_id, description, started_at, ended_at, rate)
     SELECT $1, $2, $3, $4, $5, COALESCE($6, default_rate) FROM clients WHERE id = $1
     RETURNING id`,
    [
      body.client_id,
      body.project_id ?? null,
      body.description,
      body.started_at,
      body.ended_at,
      body.rate ?? null,
    ]
  );
  if (!rows[0]) throw new HttpError(404, 'client not found');
  const result = await pool.query(`${ENTRY_SELECT} WHERE te.id = $1`, [rows[0].id]);
  res.status(201).json(result.rows[0]);
});

async function loadUnbilledEntry(id: number) {
  const { rows } = await pool.query(
    'SELECT id, invoice_id FROM time_entries WHERE id = $1',
    [id]
  );
  if (!rows[0]) throw new HttpError(404, 'entry not found');
  if (rows[0].invoice_id != null) {
    throw new HttpError(409, 'entry is billed; void its invoice first');
  }
}

entriesRouter.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  await loadUnbilledEntry(id);
  const body = parse(entryPatch, req.body);
  const fields = Object.entries(body);
  if (fields.length === 0) throw new HttpError(400, 'no fields to update');
  const sets = fields.map(([key], i) => `${key} = $${i + 2}`).join(', ');
  await pool.query(
    `UPDATE time_entries SET ${sets}, updated_at = now() WHERE id = $1`,
    [id, ...fields.map(([, v]) => v)]
  );
  const result = await pool.query(`${ENTRY_SELECT} WHERE te.id = $1`, [id]);
  res.json(result.rows[0]);
});

entriesRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  await loadUnbilledEntry(id);
  await pool.query('DELETE FROM time_entries WHERE id = $1', [id]);
  res.status(204).end();
});
