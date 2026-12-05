import { Router } from 'express';
import { pool } from '../db/pool.js';
import { CHARGE_SELECT, RECURRING_SELECT } from '../charge-sql.js';
import {
  defaultDayOfMonth,
  firstOccurrence,
  materializeRecurringCharges,
  nextOccurrence,
} from '../recurring.js';
import {
  chargeCreate,
  chargePatch,
  chargeFilters,
  recurringCreate,
  recurringPatch,
  parse,
  idParam,
  HttpError,
} from '../validation.js';

export const chargesRouter = Router();
export const recurringChargesRouter = Router();

async function assertProjectBelongs(projectId: number | null | undefined, clientId: number) {
  if (projectId == null) return;
  const { rows } = await pool.query(
    'SELECT 1 FROM projects WHERE id = $1 AND client_id = $2',
    [projectId, clientId]
  );
  if (!rows[0]) throw new HttpError(400, 'project does not belong to that client');
}

/* ---------- one-off and generated charges ---------- */

chargesRouter.get('/', async (req, res) => {
  const f = parse(chargeFilters, req.query);
  // Bring recurring schedules up to date so due charges show up immediately.
  await materializeRecurringCharges();

  const where: string[] = [];
  const params: unknown[] = [];
  const add = (clause: string, value: unknown) => {
    params.push(value);
    where.push(clause.replace('?', `$${params.length}`));
  };
  if (f.client_id) add('ch.client_id = ?', f.client_id);
  if (f.from) add('ch.charge_date >= ?', f.from);
  if (f.to) add('ch.charge_date <= ?', f.to);
  if (f.billed === 'true') where.push('ch.invoice_id IS NOT NULL');
  if (f.billed === 'false') where.push('ch.invoice_id IS NULL');

  const { rows } = await pool.query(
    `${CHARGE_SELECT}
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY ch.charge_date DESC, ch.id DESC`,
    params
  );
  res.json(rows);
});

chargesRouter.post('/', async (req, res) => {
  const body = parse(chargeCreate, req.body);
  await assertProjectBelongs(body.project_id, body.client_id);
  const { rows } = await pool.query(
    `INSERT INTO charges
       (client_id, project_id, description, category, charge_date, quantity, unit_amount, reference)
     SELECT $1, $2, $3, $4, $5, $6, $7, $8 FROM clients WHERE id = $1
     RETURNING id`,
    [
      body.client_id,
      body.project_id ?? null,
      body.description,
      body.category,
      body.charge_date,
      body.quantity,
      body.unit_amount,
      body.reference || null,
    ]
  );
  if (!rows[0]) throw new HttpError(404, 'client not found');
  const result = await pool.query(`${CHARGE_SELECT} WHERE ch.id = $1`, [rows[0].id]);
  res.status(201).json(result.rows[0]);
});

async function loadUnbilledCharge(id: number) {
  const { rows } = await pool.query(
    'SELECT id, client_id, project_id, invoice_id FROM charges WHERE id = $1',
    [id]
  );
  if (!rows[0]) throw new HttpError(404, 'charge not found');
  if (rows[0].invoice_id != null) {
    throw new HttpError(409, 'charge is billed; void its invoice first');
  }
  return rows[0] as { client_id: number; project_id: number | null };
}

chargesRouter.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const current = await loadUnbilledCharge(id);
  const body = parse(chargePatch, req.body);
  if ('client_id' in body || 'project_id' in body) {
    await assertProjectBelongs(
      body.project_id !== undefined ? body.project_id : current.project_id,
      body.client_id ?? current.client_id
    );
  }
  // Touching the amount (or confirming explicitly) marks an estimate as real.
  const values: Record<string, unknown> = { ...body };
  if (body.quantity !== undefined || body.unit_amount !== undefined) {
    values.amount_confirmed = true;
  }
  if (values.reference === '') values.reference = null;
  const fields = Object.entries(values);
  if (fields.length === 0) throw new HttpError(400, 'no fields to update');
  const sets = fields.map(([key], i) => `${key} = $${i + 2}`).join(', ');
  await pool.query(
    `UPDATE charges SET ${sets}, updated_at = now() WHERE id = $1`,
    [id, ...fields.map(([, v]) => v)]
  );
  const result = await pool.query(`${CHARGE_SELECT} WHERE ch.id = $1`, [id]);
  res.json(result.rows[0]);
});

chargesRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  await loadUnbilledCharge(id);
  await pool.query('DELETE FROM charges WHERE id = $1', [id]);
  res.status(204).end();
});

/* ---------- recurring schedules ---------- */

recurringChargesRouter.get('/', async (_req, res) => {
  await materializeRecurringCharges();
  const { rows } = await pool.query(
    `${RECURRING_SELECT} ORDER BY rc.active DESC, c.name, rc.description`
  );
  res.json(rows);
});

// "Generate now": materialize everything that's due.
recurringChargesRouter.post('/run', async (_req, res) => {
  const created = await materializeRecurringCharges();
  res.json({ created });
});

recurringChargesRouter.post('/', async (req, res) => {
  const body = parse(recurringCreate, req.body);
  if (body.end_date && body.end_date < body.start_date) {
    throw new HttpError(400, 'end date must be on or after start date');
  }
  await assertProjectBelongs(body.project_id, body.client_id);
  const day = body.day_of_month ?? defaultDayOfMonth(body.start_date);
  const { rows } = await pool.query(
    `INSERT INTO recurring_charges
       (client_id, project_id, description, category, quantity, unit_amount,
        frequency, day_of_month, start_date, end_date, next_date, notes)
     SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12 FROM clients WHERE id = $1
     RETURNING id`,
    [
      body.client_id,
      body.project_id ?? null,
      body.description,
      body.category,
      body.quantity,
      body.unit_amount,
      body.frequency,
      day,
      body.start_date,
      body.end_date ?? null,
      firstOccurrence(body.start_date, day),
      body.notes || null,
    ]
  );
  if (!rows[0]) throw new HttpError(404, 'client not found');
  const result = await pool.query(`${RECURRING_SELECT} WHERE rc.id = $1`, [rows[0].id]);
  res.status(201).json(result.rows[0]);
});

// Changing the amount only affects future occurrences; charges already
// generated keep their own (editable) amounts.
recurringChargesRouter.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const body = parse(recurringPatch, req.body);
  const { rows } = await pool.query('SELECT * FROM recurring_charges WHERE id = $1', [id]);
  const current = rows[0];
  if (!current) throw new HttpError(404, 'recurring charge not found');

  if ('client_id' in body || 'project_id' in body) {
    await assertProjectBelongs(
      body.project_id !== undefined ? body.project_id : current.project_id,
      body.client_id ?? current.client_id
    );
  }
  const start: string = body.start_date ?? current.start_date;
  const end: string | null = body.end_date !== undefined ? body.end_date : current.end_date;
  if (end && end < start) throw new HttpError(400, 'end date must be on or after start date');

  const values: Record<string, unknown> = { ...body };
  if (values.notes === '') values.notes = null;
  if (body.next_date === undefined) {
    const day: number = body.day_of_month ?? current.day_of_month;
    const generated = await pool.query(
      'SELECT 1 FROM charges WHERE recurring_charge_id = $1 LIMIT 1',
      [id]
    );
    if (body.start_date !== undefined && !generated.rows[0]) {
      // Nothing generated yet: the schedule starts over from the new start.
      values.next_date = firstOccurrence(start, day);
    } else if (body.day_of_month !== undefined) {
      // Keep the cadence; just move the pending occurrence within its month.
      values.next_date = `${String(current.next_date).slice(0, 8)}${String(day).padStart(2, '0')}`;
    }
    if (body.active === true && !current.active) {
      // Resuming a paused schedule skips the occurrences missed while paused
      // rather than back-billing them.
      const today = (await pool.query('SELECT CURRENT_DATE AS today')).rows[0].today;
      let next = (values.next_date as string | undefined) ?? current.next_date;
      while (next < today) {
        next = nextOccurrence(next, body.frequency ?? current.frequency, day);
      }
      values.next_date = next;
    }
  }

  const fields = Object.entries(values);
  if (fields.length === 0) throw new HttpError(400, 'no fields to update');
  const sets = fields.map(([key], i) => `${key} = $${i + 2}`).join(', ');
  await pool.query(`UPDATE recurring_charges SET ${sets} WHERE id = $1`, [
    id,
    ...fields.map(([, v]) => v),
  ]);
  const result = await pool.query(`${RECURRING_SELECT} WHERE rc.id = $1`, [id]);
  res.json(result.rows[0]);
});

// FK is ON DELETE SET NULL: generated charges are kept as one-off charges.
recurringChargesRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const result = await pool.query('DELETE FROM recurring_charges WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, 'recurring charge not found');
  res.status(204).end();
});
