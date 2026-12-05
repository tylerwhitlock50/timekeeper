-- Optional monthly hour budget per client.
--   cap      = don't exceed this many hours a month
--   retainer = target hours to deliver each month
ALTER TABLE clients ADD COLUMN monthly_hours_budget numeric(6,2)
  CHECK (monthly_hours_budget IS NULL OR monthly_hours_budget > 0);
ALTER TABLE clients ADD COLUMN budget_kind text
  CHECK (budget_kind IS NULL OR budget_kind IN ('cap', 'retainer'));
