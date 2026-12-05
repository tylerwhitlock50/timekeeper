import PDFDocument from 'pdfkit';
import type { Writable } from 'node:stream';
import type { BusinessSettings, InvoiceDetail } from '../types.js';

const MARGIN = 50;
const PAGE_WIDTH = 612; // US Letter
const PAGE_HEIGHT = 792;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_Y = PAGE_HEIGHT - 44; // inside the bottom margin, below the 730 table limit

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

export function renderInvoicePdf(
  invoice: InvoiceDetail,
  settings: BusinessSettings,
  out: Writable
): void {
  const doc = new PDFDocument({ size: 'LETTER', margin: MARGIN });
  doc.pipe(out);

  // Header: business identity on the left, invoice meta on the right.
  const brandWidth = CONTENT_WIDTH * 0.6;
  doc
    .font('Helvetica-Bold')
    .fontSize(24)
    .text(settings.business_name, MARGIN, MARGIN, { width: brandWidth });
  const fromLines = [
    ...(settings.business_address ? settings.business_address.split(/\r?\n/) : []),
    ...[settings.business_email, settings.business_phone].filter(
      (v): v is string => !!v
    ),
    ...(settings.tax_id ? [`Tax ID: ${settings.tax_id}`] : []),
  ];
  doc.font('Helvetica').fontSize(9).fillColor('#555555');
  let headerBottom = doc.y;
  for (const line of fromLines) {
    doc.text(line, MARGIN, headerBottom, { width: brandWidth });
    headerBottom = doc.y;
  }
  doc.fillColor('#000000');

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
  let y = Math.max(MARGIN + 70, headerBottom + 20);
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
  y = drawTableHeader(doc, y);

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
    y = doc.y;
  }

  // Payment instructions
  if (settings.payment_instructions) {
    y += 28;
    doc.font('Helvetica').fontSize(9.5);
    const blockHeight =
      14 + doc.heightOfString(settings.payment_instructions, { width: CONTENT_WIDTH });
    if (y + blockHeight > FOOTER_Y - 12) {
      doc.addPage();
      y = MARGIN;
    }
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor('#555555')
      .text('PAYMENT INSTRUCTIONS', MARGIN, y);
    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#000000')
      .text(settings.payment_instructions, MARGIN, doc.y + 2, { width: CONTENT_WIDTH });
  }

  // Footer, pinned to the bottom of the last page.
  if (settings.invoice_footer) {
    // Drawing inside the bottom margin would otherwise trigger an automatic page break.
    const bottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#777777')
      .text(settings.invoice_footer, MARGIN, FOOTER_Y, {
        width: CONTENT_WIDTH,
        align: 'center',
        height: PAGE_HEIGHT - FOOTER_Y - 20,
        ellipsis: true,
      });
    doc.page.margins.bottom = bottomMargin;
    doc.fillColor('#000000');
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
