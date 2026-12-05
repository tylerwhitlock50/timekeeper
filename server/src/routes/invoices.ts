import { Router } from 'express';
import { pool, withTransaction } from '../db/pool.js';
import { ENTRY_SELECT, ENTRY_AMOUNT_SQL } from '../entry-sql.js';
import { invoiceCreate, invoicePatch, parse, idParam, HttpError } from '../validation.js';
import { renderInvoicePdf } from '../pdf/invoice-pdf.js';
import type { InvoiceDetail, TimeEntry } from '../types.js';

export const invoicesRouter = Router();

const INVOICE_SELECT = `
  SELECT i.*, c.name AS client_name, c.contact_name, c.email, c.address,
    (SELECT count(*)::int FROM time_entries te WHERE te.invoice_id = i.id) AS entry_count,
    CASE
      WHEN i.paid_on IS NOT NULL THEN 'paid'
      WHEN i.due_date < CURRENT_DATE THEN 'overdue'
      WHEN i.sent_at IS NOT NULL THEN 'sent'
      ELSE 'draft'
    END AS status,
    CASE WHEN i.paid_on IS NULL AND i.due_date < CURRENT_DATE
      THEN CURRENT_DATE - i.due_date ELSE 0 END AS days_overdue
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

    const year = new Date().getFullYear();
    const countResult = await tx.query(
      `SELECT count(*)::int AS n FROM invoices WHERE invoice_number LIKE $1`,
      [`TW-${year}-%`]
    );
    const invoiceNumber = `TW-${year}-${String(countResult.rows[0].n + 1).padStart(4, '0')}`;

    const inserted = await tx.query(
      `INSERT INTO invoices (invoice_number, client_id, total, notes, due_date)
       VALUES ($1, $2, $3, $4, COALESCE($5::date, CURRENT_DATE + $6::int))
       RETURNING id`,
      [
        invoiceNumber,
        body.client_id,
        totalResult.rows[0].total,
        body.notes ?? null,
        body.due_date ?? null,
        body.terms_days ?? 30,
      ]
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
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${invoice.invoice_number}.pdf"`
  );
  renderInvoicePdf(invoice, res);
});

// Payment tracking: mark sent / paid / unpaid, change due date.
invoicesRouter.patch('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  const body = parse(invoicePatch, req.body);

  // Supplying a paid date implies "mark paid" unless explicitly unpaying.
  const markPaid = body.paid ?? (body.paid_on !== undefined ? true : undefined);
  if (markPaid === false && body.paid_on !== undefined) {
    throw new HttpError(400, 'paid_on cannot be set when marking unpaid');
  }
  if (markPaid === true && body.sent === false) {
    throw new HttpError(400, 'a paid invoice must be marked sent');
  }

  await withTransaction(async (tx) => {
    const current = await tx.query(
      'SELECT paid_on FROM invoices WHERE id = $1 FOR UPDATE',
      [id]
    );
    if (!current.rows[0]) throw new HttpError(404, 'invoice not found');
    const willBePaid = markPaid ?? current.rows[0].paid_on != null;
    if (body.sent === false && willBePaid) {
      throw new HttpError(409, 'invoice is paid; mark it unpaid first');
    }

    const sets: string[] = [];
    const params: unknown[] = [id];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      sets.push(sql.replace('?', `$${params.length}`));
    };

    if (body.sent === true) sets.push('sent_at = COALESCE(sent_at, now())');
    if (body.sent === false) sets.push('sent_at = NULL');
    if (markPaid === true) {
      // Paying implies it went out; keep an existing paid date unless a new one is given.
      if (body.sent === undefined) sets.push('sent_at = COALESCE(sent_at, now())');
      if (body.paid_on !== undefined) add('paid_on = ?::date', body.paid_on);
      else sets.push('paid_on = COALESCE(paid_on, CURRENT_DATE)');
    }
    if (markPaid === false) sets.push('paid_on = NULL');
    if (body.due_date !== undefined) add('due_date = ?::date', body.due_date);
    if (body.payment_note !== undefined) add('payment_note = ?', body.payment_note || null);

    if (sets.length > 0) {
      await tx.query(`UPDATE invoices SET ${sets.join(', ')} WHERE id = $1`, params);
    }
  });

  res.json(await loadInvoiceDetail(id));
});

invoicesRouter.delete('/:id', async (req, res) => {
  const id = idParam(req.params.id);
  // FK is ON DELETE SET NULL: deleting the invoice un-bills its entries.
  // Paid invoices are part of the books; they must be marked unpaid first.
  const result = await pool.query(
    'DELETE FROM invoices WHERE id = $1 AND paid_on IS NULL',
    [id]
  );
  if (result.rowCount === 0) {
    const exists = await pool.query('SELECT 1 FROM invoices WHERE id = $1', [id]);
    if (exists.rowCount === 0) throw new HttpError(404, 'invoice not found');
    throw new HttpError(409, 'invoice is paid; mark it unpaid before voiding');
  }
  res.status(204).end();
});
