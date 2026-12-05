# Timekeeper

Simple time tracking + invoicing for TW-Analytics. Clock in/out per client
(with optional project + description), set a rate per line item, track what's
been billed, and generate invoice PDFs.

## Stack

- **Server:** Node + Express 5 + TypeScript, plain SQL via `pg`, pdfkit for PDFs
- **Client:** React (Vite) + TanStack Query
- **DB:** any Postgres — configured entirely by `DATABASE_URL`

Migrations live in `server/migrations/*.sql` and apply automatically on server
boot (tracked in a `schema_migrations` table, safe to re-run).

## Development (Windows/Mac/Linux)

```sh
cp .env.example .env        # defaults match docker-compose
docker compose up -d        # Postgres 16 on host port 5433
npm install
npm run dev                 # API on :3000, Vite dev server on :5173
```

Open http://localhost:5173. The Vite dev server proxies `/api` to the server.

Useful scripts:

| command | what it does |
|---|---|
| `npm run dev` | server (tsx watch) + client (vite) together |
| `npm run build` | compile server to `server/dist`, build client to `client/dist` |
| `npm start` | run the production server (serves API + built frontend on one port) |
| `npm run migrate` | apply pending migrations without starting the server |
| `npm run smoke` | API smoke test against a running server |

## Concepts

- A **running timer** is just a time entry with no end time; the database
  enforces at most one. Clocking in while one runs offers "stop & switch".
- Each entry's **rate is snapshotted** from the client's default at creation
  (override per entry). Changing a client's rate never rewrites history.
- **Billed = attached to an invoice.** Billed entries are locked; void the
  invoice to unlock them. Voiding returns entries to unbilled automatically.
- **Charges** are non-time invoice lines (reimbursements, subscriptions, fixed
  fees), billed and locked exactly like entries. A **recurring charge** (e.g. a
  client's DigitalOcean bill on your card) generates an unbilled charge each
  period, on boot, hourly, and whenever charges are listed. Its amount is an
  estimate until you edit or confirm it against the real bill.
- Invoice PDFs are **regenerated on demand** from the locked entries, so past
  invoices can always be re-downloaded.

## Deploying to the Linux box

One-time setup:

```sh
sudo -u postgres createuser timekeeper -P     # pick a password
sudo -u postgres createdb timekeeper -O timekeeper
sudo mkdir -p /opt/timekeeper && sudo chown $USER /opt/timekeeper
git clone <repo> /opt/timekeeper && cd /opt/timekeeper
npm ci && npm run build
sudo cp deploy/timekeeper.service /etc/systemd/system/
sudo nano /etc/systemd/system/timekeeper.service   # set DATABASE_URL password
sudo systemctl daemon-reload && sudo systemctl enable --now timekeeper
```

The app is then at `http://<server>:3000`. Migrations run on boot.

Updating:

```sh
cd /opt/timekeeper && git pull && npm ci && npm run build
sudo systemctl restart timekeeper
```

## Configuration

| env var | meaning | default |
|---|---|---|
| `DATABASE_URL` | Postgres connection string | — (required) |
| `PORT` | HTTP port for API + frontend | `3000` |

`.env` at the repo root is loaded in dev; in production use systemd
`Environment=` lines (or any other way of setting real env vars).
