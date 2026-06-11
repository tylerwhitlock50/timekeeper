// Shared SELECT for time entries with joined names and computed hours/amount.
// Hours are never stored; they're derived here so every consumer (lists,
// invoices, PDFs) agrees on the rounding: hours to 2dp, then amount to 2dp.

export const ENTRY_HOURS_SQL = `round(extract(epoch FROM te.ended_at - te.started_at)::numeric / 3600, 2)`;
export const ENTRY_AMOUNT_SQL = `round(${ENTRY_HOURS_SQL} * te.rate, 2)`;

export const ENTRY_SELECT = `
  SELECT
    te.id, te.client_id, te.project_id, te.description,
    te.started_at, te.ended_at, te.rate, te.invoice_id,
    c.name AS client_name, p.name AS project_name, i.invoice_number,
    CASE WHEN te.ended_at IS NULL THEN NULL ELSE ${ENTRY_HOURS_SQL} END AS hours,
    CASE WHEN te.ended_at IS NULL THEN NULL ELSE ${ENTRY_AMOUNT_SQL} END AS amount
  FROM time_entries te
  JOIN clients c ON c.id = te.client_id
  LEFT JOIN projects p ON p.id = te.project_id
  LEFT JOIN invoices i ON i.id = te.invoice_id
`;
