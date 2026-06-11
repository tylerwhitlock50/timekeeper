import { Router } from 'express';
import { pool, withTransaction } from '../db/pool.js';
import { ENTRY_SELECT } from '../entry-sql.js';
import { timerStart, timerStop, parse, HttpError } from '../validation.js';

export const timerRouter = Router();

async function getRunningEntry() {
  const { rows } = await pool.query(`${ENTRY_SELECT} WHERE te.ended_at IS NULL`);
  return rows[0] ?? null;
}

timerRouter.get('/', async (_req, res) => {
  res.json(await getRunningEntry());
});

timerRouter.post('/start', async (req, res) => {
  const body = parse(timerStart, req.body);

  const running = await getRunningEntry();
  if (running && !body.stop_current) {
    throw new HttpError(409, 'a timer is already running', { running });
  }

  if (body.project_id != null) {
    const { rows } = await pool.query(
      'SELECT 1 FROM projects WHERE id = $1 AND client_id = $2',
      [body.project_id, body.client_id]
    );
    if (!rows[0]) throw new HttpError(400, 'project does not belong to that client');
  }

  const newId = await withTransaction(async (tx) => {
    if (running) {
      // GREATEST guards the ended_at > started_at CHECK on instant switches.
      await tx.query(
        `UPDATE time_entries
         SET ended_at = GREATEST(now(), started_at + interval '1 second'), updated_at = now()
         WHERE ended_at IS NULL`
      );
    }
    const { rows } = await tx.query(
      `INSERT INTO time_entries (client_id, project_id, description, started_at, rate)
       SELECT $1, $2, $3, now(), default_rate FROM clients WHERE id = $1
       RETURNING id`,
      [body.client_id, body.project_id ?? null, body.description]
    );
    if (!rows[0]) throw new HttpError(404, 'client not found');
    return rows[0].id as number;
  });

  const { rows } = await pool.query(`${ENTRY_SELECT} WHERE te.id = $1`, [newId]);
  res.status(201).json(rows[0]);
});

timerRouter.post('/stop', async (req, res) => {
  const body = parse(timerStop, req.body);
  const { rows } = await pool.query(
    `UPDATE time_entries
     SET ended_at = GREATEST(now(), started_at + interval '1 second'),
         description = COALESCE($1, description),
         updated_at = now()
     WHERE ended_at IS NULL
     RETURNING id`,
    [body.description ?? null]
  );
  if (!rows[0]) throw new HttpError(404, 'no timer is running');
  const result = await pool.query(`${ENTRY_SELECT} WHERE te.id = $1`, [rows[0].id]);
  res.json(result.rows[0]);
});
