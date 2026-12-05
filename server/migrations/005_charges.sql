-- Non-time charges (reimbursements, subscriptions, fixed fees) and the
-- recurring schedules that generate them. Amounts are never stored; they're
-- derived as round(quantity * unit_amount, 2) in charge-sql.ts.

CREATE TABLE recurring_charges (
  id            serial PRIMARY KEY,
  client_id     integer NOT NULL REFERENCES clients(id),
  project_id    integer REFERENCES projects(id),
  description   text NOT NULL,
  category      text NOT NULL DEFAULT 'reimbursement',
  quantity      numeric(10,2) NOT NULL DEFAULT 1,
  unit_amount   numeric(12,2) NOT NULL,
  frequency     text NOT NULL CHECK (frequency IN ('monthly', 'quarterly', 'yearly')),
  -- Capped at 28 so every month has the day and month math stays simple.
  day_of_month  smallint NOT NULL CHECK (day_of_month BETWEEN 1 AND 28),
  start_date    date NOT NULL,
  end_date      date,
  next_date     date NOT NULL, -- next occurrence still to be generated
  active        boolean NOT NULL DEFAULT true,
  notes         text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE charges (
  id                  serial PRIMARY KEY,
  client_id           integer NOT NULL REFERENCES clients(id),
  project_id          integer REFERENCES projects(id),
  description         text NOT NULL,
  category            text NOT NULL DEFAULT 'other',
  charge_date         date NOT NULL,
  quantity            numeric(10,2) NOT NULL DEFAULT 1,
  unit_amount         numeric(12,2) NOT NULL,
  reference           text,
  recurring_charge_id integer REFERENCES recurring_charges(id) ON DELETE SET NULL,
  -- false for generated charges until the user confirms the real amount.
  amount_confirmed    boolean NOT NULL DEFAULT true,
  invoice_id          integer REFERENCES invoices(id) ON DELETE SET NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  -- Idempotent generation: one charge per schedule per occurrence date.
  UNIQUE (recurring_charge_id, charge_date)
);

CREATE INDEX charges_by_client_date ON charges (client_id, charge_date);
CREATE INDEX charges_by_invoice ON charges (invoice_id);
CREATE INDEX recurring_charges_due ON recurring_charges (next_date) WHERE active;
