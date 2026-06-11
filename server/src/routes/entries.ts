import { Router } from 'express';
import { pool } from '../db/pool.js';
import { ENTRY_SELECT } from '../entry-sql.js';
import {
  entryCreate,
  entryPatch,
  entryFilters,
  parse,
  idParam,
  HttpError,
} from '../validation.js';

export const entriesRouter = Router();

entriesRouter.get('/', async (req, res) => {
  const f = parse(entryFilters, req.query);
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (clause: string, value: unknown) => {
    params.push(value);
    where.push(clause.replace('?', `$${params.length}`));
  };
  if (f.client_id) add('te.client_id = ?', f.client_id);
  if (f.project_id) add('te.project_id = ?', f.project_id);
  if (f.from) add('te.started_at >= ?', f.from);
  if (f.to) add('te.started_at < ?', f.to);
  if (f.billed === 'true') where.push('te.invoice_id IS NOT NULL');
  if (f.billed === 'false') where.push('te.invoice_id IS NULL');

  const { rows } = await pool.query(
    `${ENTRY_SELECT}
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY te.started_at DESC`,
    params
  );
  res.json(rows);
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
