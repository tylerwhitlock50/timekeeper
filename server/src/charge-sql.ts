// Shared SELECTs for charges and recurring schedules, with joined names and
// computed amounts. Like entry-sql.ts, amounts are never stored: they're
// derived here so lists, invoices and PDFs all agree on the rounding.

export const CHARGE_AMOUNT_SQL = `round(ch.quantity * ch.unit_amount, 2)`;

export const CHARGE_SELECT = `
  SELECT
    ch.id, ch.client_id, ch.project_id, ch.description, ch.category,
    ch.charge_date, ch.quantity, ch.unit_amount, ch.reference,
    ch.recurring_charge_id, ch.amount_confirmed, ch.invoice_id,
    ch.created_at, ch.updated_at,
    c.name AS client_name, p.name AS project_name, i.invoice_number,
    ${CHARGE_AMOUNT_SQL} AS amount
  FROM charges ch
  JOIN clients c ON c.id = ch.client_id
  LEFT JOIN projects p ON p.id = ch.project_id
  LEFT JOIN invoices i ON i.id = ch.invoice_id
`;

export const RECURRING_SELECT = `
  SELECT
    rc.*,
    c.name AS client_name, p.name AS project_name,
    round(rc.quantity * rc.unit_amount, 2) AS amount
  FROM recurring_charges rc
  JOIN clients c ON c.id = rc.client_id
  LEFT JOIN projects p ON p.id = rc.project_id
`;
