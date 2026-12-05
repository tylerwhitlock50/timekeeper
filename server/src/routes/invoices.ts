import { Router } from 'express';
import { pool, withTransaction } from '../db/pool.js';
import { ENTRY_SELECT, ENTRY_AMOUNT_SQL } from '../entry-sql.js';
import { CHARGE_SELECT, CHARGE_AMOUNT_SQL } from '../charge-sql.js';
import { invoiceCreate, parse, idParam, HttpError } from '../validation.js';
import { renderInvoicePdf } from '../pdf/invoice-pdf.js';
import type { Charge, InvoiceDetail, TimeEntry } from '../types.js';

export const invoicesRouter = Router();

const INVOICE_SELECT = `
  SELECT i.*, c.name AS client_name, c.contact_name, c.email, c.address,
    (SELECT count(*)::int FROM time_entries te WHERE te.invoice_id = i.id) AS entry_count,
    (SELECT count(*)::int FROM charges ch WHERE ch.invoice_id = i.id) AS charge_count
  FROM invoices i
  JOIN clients c ON c.id = i.client_id
`;

invoicesRouter.get('/', async (_req, res) => {
  const { rows } = await pool.query(`${INVOICE_SELECT} ORDER BY i.id DESC`);
  res.json(rows);
});

invoicesRouter.post('/', async (req, res) => {
  const body = parse(invoiceCreate, req.body);

  const invoiceId = await withTransaction(async (tx) => {
    const locked = await tx.query(
      `SELECT id FROM time_entries
       WHERE id = ANY($1) AND client_id = $2 AND invoice_id IS NULL AND ended_at IS NOT NULL
       FOR UPDATE`,
      [body.entry_ids, body.client_id]
    );
    if (locked.rowCount !== body.entry_ids.length) {
      throw new HttpError(
        409,
        'some entries are already billed, still running, or belong to another client'
      );
    }
    if (body.charge_ids.length > 0) {
      const lockedCharges = await tx.query(
        `SELECT id FROM charges
         WHERE id = ANY($1) AND client_id = $2 AND invoice_id IS NULL
         FOR UPDATE`,
        [body.charge_ids, body.client_id]
      );
      if (lockedCharges.rowCount !== body.charge_ids.length) {
        throw new HttpError(
          409,
          'some charges are already billed or belong to another client'
        );
      }
    }

    // Total = time + charges, summed in SQL so rounding matches every view.
    const totalResult = await tx.query(
      `SELECT (
         (SELECT COALESCE(sum(${ENTRY_AMOUNT_SQL}), 0) FROM time_entries te WHERE te.id = ANY($1))
         + (SELECT COALESCE(sum(${CHARGE_AMOUNT_SQL}), 0) FROM charges ch WHERE ch.id = ANY($2))
       )::numeric(12,2) AS total`,
      [body.entry_ids, body.charge_ids]
    );

    const year = new Date().getFullYear();
    const countResult = await tx.query(
      `SELECT count(*)::int AS n FROM invoices WHERE invoice_number LIKE $1`,
      [`TW-${year}-%`]
    );
    const invoiceNumber = `TW-${year}-${String(countResult.rows[0].n + 1).padStart(4, '0')}`;

    const inserted = await tx.query(
      `INSERT INTO invoices (invoice_number, client_id, total, notes)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [invoiceNumber, body.client_id, totalResult.rows[0].total, body.notes ?? null]
    );
    await tx.query(`UPDATE time_entries SET invoice_id = $1 WHERE id = ANY($2)`, [
      inserted.rows[0].id,
      body.entry_ids,
    ]);
    if (body.charge_ids.length > 0) {
      await tx.query(`UPDATE charges SET invoice_id = $1 WHERE id = ANY($2)`, [
        inserted.rows[0].id,
        body.charge_ids,
      ]);
    }
    return inserted.rows[0].id as number;
  });

  res.status(201).json(await loadInvoiceDetail(invoiceId));
});

async function loadInvoiceDetail(id: number): Promise<InvoiceDetail> {
  const { rows } = await pool.query(`${INVOICE_SELECT} WHERE i.id = $1`, [id]);
  if (!rows[0]) throw new HttpError(404, 'invoice not found');
  const entries = await pool.query(
    `${ENTRY_SELECT} WHERE te.invoice_id = $1 ORDER BY te.started_at`,
    [id]
  );
  const charges = await pool.query(
    `${CHARGE_SELECT} WHERE ch.invoice_id = $1 ORDER BY ch.charge_date, ch.id`,
    [id]
  );
  const subtotals = await pool.query(
    `SELECT
       (SELECT COALESCE(sum(${ENTRY_AMOUNT_SQL}), 0) FROM time_entries te WHERE te.invoice_id = $1)::numeric(12,2) AS time_subtotal,
       (SELECT COALESCE(sum(${CHARGE_AMOUNT_SQL}), 0) FROM charges ch WHERE ch.invoice_id = $1)::numeric(12,2) AS charges_subtotal`,
    [id]
  );
  return {
    ...rows[0],
    entries: entries.rows as TimeEntry[],
    charges: charges.rows as Charge[],
    ...subtotals.rows[0],
  };
}

invoicesRouter.get('/:id', async (req, res) => {
  res.json(await loadInvoiceDetail(idParam(req.params.id)));
});

invoicesRouter.get('/:id/pdf', async (req, res) => {
  const invoice = await loadInvoiceDetail(idParam(req.params.id));
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${invoice.invoice_number}.pdf"`
  );
  renderInvoicePdf(invoice, res);
});

invoicesRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  // FK is ON DELETE SET NULL: deleting the invoice un-bills its entries and charges.
  const result = await pool.query('DELETE FROM invoices WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, 'invoice not found');
  res.status(204).end();
});
