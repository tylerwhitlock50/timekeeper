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
} from '../validation.js';

export const clientsRouter = Router();
export const projectsRouter = Router();

clientsRouter.get('/', async (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const { rows } = await pool.query(
    `SELECT * FROM clients ${includeArchived ? '' : 'WHERE NOT archived'} ORDER BY name`
  );
  res.json(rows);
});

clientsRouter.post('/', async (req, res) => {
  const body = parse(clientCreate, req.body);
  const { rows } = await pool.query(
    `INSERT INTO clients (name, contact_name, email, address, default_rate)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [body.name, body.contact_name ?? null, body.email ?? null, body.address ?? null, body.default_rate]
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
