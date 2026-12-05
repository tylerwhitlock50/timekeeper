import { Router } from 'express';
import { pool, withTransaction } from '../db/pool.js';
import { ENTRY_SELECT, ENTRY_AMOUNT_SQL } from '../entry-sql.js';
import { invoiceCreate, parse, idParam, HttpError } from '../validation.js';
import { renderInvoicePdf } from '../pdf/invoice-pdf.js';
import { loadSettings } from './settings.js';
import type { InvoiceDetail, TimeEntry } from '../types.js';

export const invoicesRouter = Router();

const INVOICE_SELECT = `
  SELECT i.*, c.name AS client_name, c.contact_name, c.email, c.address,
    (SELECT count(*)::int FROM time_entries te WHERE te.invoice_id = i.id) AS entry_count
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

    const totalResult = await tx.query(
      `SELECT COALESCE(sum(${ENTRY_AMOUNT_SQL}), 0)::numeric(12,2) AS total
       FROM time_entries te WHERE te.id = ANY($1)`,
      [body.entry_ids]
    );

    const prefixResult = await tx.query(`SELECT invoice_prefix FROM settings WHERE id = 1`);
    const prefix: string = prefixResult.rows[0]?.invoice_prefix ?? 'TW';
    const year = new Date().getFullYear();
    const countResult = await tx.query(
      `SELECT count(*)::int AS n FROM invoices WHERE invoice_number LIKE $1`,
      [`${prefix}-${year}-%`]
    );
    const invoiceNumber = `${prefix}-${year}-${String(countResult.rows[0].n + 1).padStart(4, '0')}`;

    const inserted = await tx.query(
      `INSERT INTO invoices (invoice_number, client_id, total, notes)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [invoiceNumber, body.client_id, totalResult.rows[0].total, body.notes ?? null]
    );
    await tx.query(`UPDATE time_entries SET invoice_id = $1 WHERE id = ANY($2)`, [
      inserted.rows[0].id,
      body.entry_ids,
    ]);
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
  return { ...rows[0], entries: entries.rows as TimeEntry[] };
}

invoicesRouter.get('/:id', async (req, res) => {
  res.json(await loadInvoiceDetail(idParam(req.params.id)));
});

invoicesRouter.get('/:id/pdf', async (req, res) => {
  const invoice = await loadInvoiceDetail(idParam(req.params.id));
  const settings = await loadSettings();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${invoice.invoice_number}.pdf"`
  );
  renderInvoicePdf(invoice, settings, res);
});

invoicesRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  // FK is ON DELETE SET NULL: deleting the invoice un-bills its entries.
  const result = await pool.query('DELETE FROM invoices WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, 'invoice not found');
  res.status(204).end();
});
