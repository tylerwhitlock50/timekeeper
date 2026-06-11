CREATE TABLE clients (
  id            serial PRIMARY KEY,
  name          text NOT NULL,
  contact_name  text,
  email         text,
  address       text,
  default_rate  numeric(10,2) NOT NULL DEFAULT 0,
  archived      boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE projects (
  id         serial PRIMARY KEY,
  client_id  integer NOT NULL REFERENCES clients(id),
  name       text NOT NULL,
  archived   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (client_id, name)
);

CREATE TABLE invoices (
  id             serial PRIMARY KEY,
  invoice_number text NOT NULL UNIQUE,
  client_id      integer NOT NULL REFERENCES clients(id),
  issue_date     date NOT NULL DEFAULT CURRENT_DATE,
  total          numeric(12,2) NOT NULL,
  notes          text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE time_entries (
  id          serial PRIMARY KEY,
  client_id   integer NOT NULL REFERENCES clients(id),
  project_id  integer REFERENCES projects(id),
  description text NOT NULL DEFAULT '',
  started_at  timestamptz NOT NULL,
  ended_at    timestamptz,
  rate        numeric(10,2) NOT NULL,
  invoice_id  integer REFERENCES invoices(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT entry_times_valid CHECK (ended_at IS NULL OR ended_at > started_at)
);

-- At most one running timer, enforced by the database.
CREATE UNIQUE INDEX one_running_entry ON time_entries ((true)) WHERE ended_at IS NULL;

CREATE INDEX entries_by_client_date ON time_entries (client_id, started_at);
CREATE INDEX entries_by_invoice ON time_entries (invoice_id);
