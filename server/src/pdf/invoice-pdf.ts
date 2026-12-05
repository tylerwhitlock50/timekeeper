import PDFDocument from 'pdfkit';
import type { Writable } from 'node:stream';
import type { InvoiceDetail } from '../types.js';

const MARGIN = 50;
const PAGE_WIDTH = 612; // US Letter
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

// Table column layout: Date | Description | Hours | Rate | Amount
const COL = {
  date: { x: MARGIN, w: 70 },
  desc: { x: MARGIN + 78, w: 224 },
  hours: { x: MARGIN + 310, w: 50 },
  rate: { x: MARGIN + 368, w: 64 },
  amount: { x: MARGIN + 440, w: CONTENT_WIDTH - 440 },
};

const money = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

export function renderInvoicePdf(invoice: InvoiceDetail, out: Writable): void {
  const doc = new PDFDocument({ size: 'LETTER', margin: MARGIN });
  doc.pipe(out);

  // Header
  doc.font('Helvetica-Bold').fontSize(24).text('TW-Analytics', MARGIN, MARGIN);
  doc
    .font('Helvetica')
    .fontSize(10)
    .fillColor('#555555')
    .text('INVOICE', MARGIN, MARGIN + 4, { width: CONTENT_WIDTH, align: 'right' })
    .fillColor('#000000')
    .font('Helvetica-Bold')
    .fontSize(12)
    .text(invoice.invoice_number, { width: CONTENT_WIDTH, align: 'right' })
    .font('Helvetica')
    .fontSize(10)
    .text(`Issued ${shortDate(invoice.issue_date)}`, {
      width: CONTENT_WIDTH,
      align: 'right',
    });

  // Bill to
  let y = MARGIN + 70;
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#555555').text('BILL TO', MARGIN, y);
  doc.fillColor('#000000').font('Helvetica-Bold').fontSize(11);
  y += 16;
  doc.text(invoice.client_name, MARGIN, y);
  y = doc.y;
  doc.font('Helvetica').fontSize(10);
  const billLines = [
    ...(invoice.contact_name ? [invoice.contact_name] : []),
    ...(invoice.address ? invoice.address.split(/\r?\n/) : []),
    ...(invoice.email ? [invoice.email] : []),
  ];
  for (const line of billLines) {
    doc.text(line, MARGIN, y);
    y = doc.y;
  }

  // Table
  y = Math.max(y + 24, MARGIN + 150);
  // Charges-only invoices skip the (empty) time table.
  if (invoice.entries.length > 0 || invoice.charges.length === 0) {
    y = drawTableHeader(doc, y);
  }

  doc.font('Helvetica').fontSize(9.5);
  for (const entry of invoice.entries) {
    const desc = entry.project_name
      ? `${entry.project_name} — ${entry.description || 'Work performed'}`
      : entry.description || 'Work performed';
    const rowHeight =
      Math.max(doc.heightOfString(desc, { width: COL.desc.w }), 12) + 8;

    if (y + rowHeight > 730) {
      doc.addPage();
      y = drawTableHeader(doc, MARGIN);
      doc.font('Helvetica').fontSize(9.5);
    }

    doc.text(shortDate(entry.started_at), COL.date.x, y, { width: COL.date.w });
    doc.text(desc, COL.desc.x, y, { width: COL.desc.w });
    doc.text((entry.hours ?? 0).toFixed(2), COL.hours.x, y, {
      width: COL.hours.w,
      align: 'right',
    });
    doc.text(money(entry.rate), COL.rate.x, y, { width: COL.rate.w, align: 'right' });
    doc.text(money(entry.amount ?? 0), COL.amount.x, y, {
      width: COL.amount.w,
      align: 'right',
    });
    y += rowHeight;
  }

  // Expenses & other charges, with time/charges subtotals
  if (invoice.charges.length > 0) {
    y = drawCharges(doc, invoice, y);
  }

  // Total
  doc
    .moveTo(MARGIN, y + 2)
    .lineTo(PAGE_WIDTH - MARGIN, y + 2)
    .strokeColor('#999999')
    .stroke();
  y += 12;
  doc.font('Helvetica-Bold').fontSize(11);
  doc.text('Total', COL.rate.x - 80, y, { width: 80 + COL.rate.w, align: 'right' });
  doc.text(money(invoice.total), COL.amount.x, y, {
    width: COL.amount.w,
    align: 'right',
  });

  // Notes
  if (invoice.notes) {
    y += 36;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#555555').text('NOTES', MARGIN, y);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#000000')
      .text(invoice.notes, MARGIN, doc.y + 2, { width: CONTENT_WIDTH });
  }

  doc.end();
}

function drawTableHeader(doc: PDFKit.PDFDocument, y: number): number {
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#555555');
  doc.text('DATE', COL.date.x, y, { width: COL.date.w });
  doc.text('DESCRIPTION', COL.desc.x, y, { width: COL.desc.w });
  doc.text('HOURS', COL.hours.x, y, { width: COL.hours.w, align: 'right' });
  doc.text('RATE', COL.rate.x, y, { width: COL.rate.w, align: 'right' });
  doc.text('AMOUNT', COL.amount.x, y, { width: COL.amount.w, align: 'right' });
  doc
    .moveTo(MARGIN, y + 14)
    .lineTo(PAGE_WIDTH - MARGIN, y + 14)
    .strokeColor('#999999')
    .stroke();
  doc.fillColor('#000000');
  return y + 22;
}

function drawChargesHeader(doc: PDFKit.PDFDocument, y: number): number {
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#555555');
  doc.text('DATE', COL.date.x, y, { width: COL.date.w });
  doc.text('DESCRIPTION', COL.desc.x, y, { width: COL.desc.w });
  doc.text('QTY', COL.hours.x, y, { width: COL.hours.w, align: 'right' });
  doc.text('UNIT', COL.rate.x, y, { width: COL.rate.w, align: 'right' });
  doc.text('AMOUNT', COL.amount.x, y, { width: COL.amount.w, align: 'right' });
  doc
    .moveTo(MARGIN, y + 14)
    .lineTo(PAGE_WIDTH - MARGIN, y + 14)
    .strokeColor('#999999')
    .stroke();
  doc.fillColor('#000000');
  return y + 22;
}

// Charge dates are plain 'YYYY-MM-DD'; parse as local so they don't shift a day.
const chargeDate = (iso: string) => shortDate(`${iso.slice(0, 10)}T00:00:00`);

/** "Expenses & other charges" table plus time/charges subtotals. Returns y. */
function drawCharges(doc: PDFKit.PDFDocument, invoice: InvoiceDetail, y: number): number {
  if (invoice.entries.length > 0) y += 18;
  if (y + 60 > 730) {
    doc.addPage();
    y = MARGIN;
  }
  doc
    .font('Helvetica-Bold')
    .fontSize(10)
    .fillColor('#555555')
    .text('EXPENSES & OTHER CHARGES', MARGIN, y);
  y = drawChargesHeader(doc, y + 18);

  for (const charge of invoice.charges) {
    const desc = charge.project_name
      ? `${charge.project_name} — ${charge.description}`
      : charge.description;
    doc.font('Helvetica').fontSize(9.5);
    const descHeight = doc.heightOfString(desc, { width: COL.desc.w });
    const refHeight = charge.reference
      ? doc.fontSize(8.5).heightOfString(charge.reference, { width: COL.desc.w }) + 2
      : 0;
    doc.fontSize(9.5);
    const rowHeight = Math.max(descHeight + refHeight, 12) + 8;

    if (y + rowHeight > 730) {
      doc.addPage();
      y = drawChargesHeader(doc, MARGIN);
      doc.font('Helvetica').fontSize(9.5);
    }

    doc.text(chargeDate(charge.charge_date), COL.date.x, y, { width: COL.date.w });
    doc.text(desc, COL.desc.x, y, { width: COL.desc.w });
    if (charge.reference) {
      doc
        .fontSize(8.5)
        .fillColor('#777777')
        .text(charge.reference, COL.desc.x, y + descHeight + 2, { width: COL.desc.w })
        .fillColor('#000000')
        .fontSize(9.5);
    }
    doc.text(String(charge.quantity), COL.hours.x, y, {
      width: COL.hours.w,
      align: 'right',
    });
    doc.text(money(charge.unit_amount), COL.rate.x, y, {
      width: COL.rate.w,
      align: 'right',
    });
    doc.text(money(charge.amount), COL.amount.x, y, {
      width: COL.amount.w,
      align: 'right',
    });
    y += rowHeight;
  }

  // Subtotals (the caller then draws the grand total)
  if (y + 70 > 730) {
    doc.addPage();
    y = MARGIN;
  }
  doc
    .moveTo(MARGIN, y + 2)
    .lineTo(PAGE_WIDTH - MARGIN, y + 2)
    .strokeColor('#999999')
    .stroke();
  y += 12;
  doc.font('Helvetica').fontSize(10);
  const subtotals: [string, number][] = [
    ['Time subtotal', invoice.time_subtotal],
    ['Charges subtotal', invoice.charges_subtotal],
  ];
  for (const [label, value] of subtotals) {
    doc.text(label, COL.rate.x - 80, y, { width: 80 + COL.rate.w, align: 'right' });
    doc.text(money(value), COL.amount.x, y, { width: COL.amount.w, align: 'right' });
    y += 16;
  }
  return y;
}
