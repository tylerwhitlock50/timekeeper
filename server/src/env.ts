import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Repo-root .env, resolved relative to this module so it works from both
// src/ (tsx) and dist/ (compiled) and regardless of cwd. Missing file is fine
// (prod gets env vars from systemd).
config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env'),
});
