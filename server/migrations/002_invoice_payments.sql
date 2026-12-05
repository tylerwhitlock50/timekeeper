-- Accounts receivable: due dates, sent/paid tracking.
-- Status (draft / sent / overdue / paid) is derived in SQL, never stored.

ALTER TABLE invoices ADD COLUMN due_date date;
UPDATE invoices SET due_date = issue_date + 30 WHERE due_date IS NULL;
ALTER TABLE invoices ALTER COLUMN due_date SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN due_date SET DEFAULT (CURRENT_DATE + 30);
ALTER TABLE invoices
  ADD CONSTRAINT invoice_due_after_issue CHECK (due_date >= issue_date);

ALTER TABLE invoices ADD COLUMN sent_at timestamptz;
-- Day the payment landed (a calendar date, like issue_date).
ALTER TABLE invoices ADD COLUMN paid_on date;
ALTER TABLE invoices ADD COLUMN payment_note text;
