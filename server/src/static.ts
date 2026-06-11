import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolve client/dist relative to this module (works from src/ via tsx and
// from dist/ when compiled), never from process.cwd().
const CLIENT_DIST = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../client/dist'
);

export function serveStatic(app: express.Express): void {
  const indexHtml = path.join(CLIENT_DIST, 'index.html');
  if (!fs.existsSync(indexHtml)) return; // dev mode: Vite serves the frontend

  app.use(express.static(CLIENT_DIST));
  // SPA fallback for client-side routes.
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(indexHtml);
    } else {
      next();
    }
  });
}
