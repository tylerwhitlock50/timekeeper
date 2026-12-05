import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { clientsRouter, projectsRouter } from './routes/clients.js';
import { timerRouter } from './routes/timer.js';
import { entriesRouter } from './routes/entries.js';
import { invoicesRouter } from './routes/invoices.js';
import { serveStatic } from './static.js';
import { HttpError } from './validation.js';

export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/clients', clientsRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/timer', timerRouter);
  app.use('/api/entries', entriesRouter);
  app.use('/api/invoices', invoicesRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'not found' });
  });

  serveStatic(app);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, ...err.extra });
      return;
    }
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr.code === '23514' && pgErr.constraint === 'invoice_due_after_issue') {
      res.status(400).json({ error: 'due date cannot be before the issue date' });
      return;
    }
    if (pgErr.code === '23514') {
      res.status(400).json({ error: 'end time must be after start time' });
      return;
    }
    if (pgErr.code === '23505' && pgErr.constraint === 'one_running_entry') {
      res.status(409).json({ error: 'a timer is already running' });
      return;
    }
    if (pgErr.code === '23505') {
      res.status(409).json({ error: 'duplicate value' });
      return;
    }
    if (pgErr.code === '23503') {
      res.status(409).json({ error: 'record is referenced by other data' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}
