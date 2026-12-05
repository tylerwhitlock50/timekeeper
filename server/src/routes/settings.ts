import { Router } from 'express';
import { pool } from '../db/pool.js';
import { settingsPatch, parse, HttpError } from '../validation.js';
import type { BusinessSettings } from '../types.js';

export const settingsRouter = Router();

/** The single settings row. The migration seeds it; re-seed defensively if it was removed. */
export async function loadSettings(): Promise<BusinessSettings> {
  await pool.query('INSERT INTO settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
  const { rows } = await pool.query('SELECT * FROM settings WHERE id = 1');
  return rows[0] as BusinessSettings;
}

settingsRouter.get('/', async (_req, res) => {
  res.json(await loadSettings());
});

settingsRouter.patch('/', async (req, res) => {
  const body = parse(settingsPatch, req.body);
  const fields = Object.entries(body);
  if (fields.length === 0) throw new HttpError(400, 'no fields to update');
  await loadSettings();
  const sets = fields.map(([key], i) => `${key} = $${i + 1}`).join(', ');
  const { rows } = await pool.query(
    `UPDATE settings SET ${sets}, updated_at = now() WHERE id = 1 RETURNING *`,
    fields.map(([, v]) => v)
  );
  res.json(rows[0]);
});
