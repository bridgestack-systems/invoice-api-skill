'use strict';

const PDFDocument = require('pdfkit');

/**
 * Generates a branded PDF invoice and pipes it into the given writable stream.
 * @param {import('../models/Invoice').default} invoice - Mongoose Invoice document
 * @param {import('stream').Writable} output - writable stream (e.g. res)
 * @returns {Promise<void>}
 */
function generatePDF(invoice, output) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    doc.on('error', reject);
    output.on('error', reject);
    doc.on('end', resolve);

    doc.pipe(output);

    const company = invoice.company || {};
    const primaryColor = company.primary_color || '#2563EB';
    const accentColor = company.accent_color || '#1E40AF';

    // ── Header band ──────────────────────────────────────────────────────────
    doc
      .rect(0, 0, doc.page.width, 120)
      .fill(primaryColor);

    // Company name
    doc
      .fillColor('#FFFFFF')
      .fontSize(26)
      .font('Helvetica-Bold')
      .text(company.name || 'Your Company', 50, 35, { width: 350 });

    // Company contact (right side of header)
    const contactLines = [
      company.address,
      [company.city, company.state, company.zip].filter(Boolean).join(', '),
      company.phone,
      company.email,
      company.website,
    ].filter(Boolean);

    doc
      .fillColor('#E0ECFF')
      .fontSize(9)
      .font('Helvetica');

    let contactY = 35;
    for (const line of contactLines) {
      doc.text(line, 350, contactY, { align: 'right', width: 200 });
      contactY += 13;
    }

    // "INVOICE" label
    doc
      .fillColor('#FFFFFF')
      .fontSize(14)
      .font('Helvetica-Bold')
      .text('INVOICE', 350, 80, { align: 'right', width: 200 });

    // ── Invoice meta (below header) ──────────────────────────────────────────
    doc.fillColor('#000000').fontSize(10).font('Helvetica');

    const metaY = 145;
    drawLabelValue(doc, 'Invoice #', invoice.invoice_number, 50, metaY, primaryColor);
    drawLabelValue(doc, 'Date', fmtDate(invoice.date_created), 50, metaY + 18, primaryColor);
    drawLabelValue(doc, 'Due Date', invoice.date_due ? fmtDate(invoice.date_due) : 'On Receipt', 50, metaY + 36, primaryColor);
    drawLabelValue(doc, 'Terms', invoice.payment_terms || 'Net 30', 50, metaY + 54, primaryColor);

    // Status badge
    const statusColor = statusBadgeColor(invoice.status);
    doc
      .roundedRect(400, metaY, 142, 22, 5)
      .fill(statusColor);
    doc
      .fillColor('#FFFFFF')
      .fontSize(10)
      .font('Helvetica-Bold')
      .text(invoice.status.toUpperCase(), 400, metaY + 6, { width: 142, align: 'center' });

    // ── Bill To ──────────────────────────────────────────────────────────────
    const billY = 235;
    doc
      .fillColor(accentColor)
      .fontSize(11)
      .font('Helvetica-Bold')
      .text('BILL TO', 50, billY);

    doc
      .fillColor('#111827')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(invoice.client_name, 50, billY + 18);

    doc
      .fillColor('#374151')
      .fontSize(10)
      .font('Helvetica');

    let billDetailY = billY + 36;
    if (invoice.client_email) {
      doc.text(invoice.client_email, 50, billDetailY);
      billDetailY += 14;
    }
    if (invoice.client_address) {
      doc.text(invoice.client_address, 50, billDetailY);
      billDetailY += 14;
    }
    if (invoice.client_phone) {
      doc.text(invoice.client_phone, 50, billDetailY);
    }

    // Tax ID (company)
    if (company.tax_id) {
      doc
        .fillColor('#6B7280')
        .fontSize(9)
        .text(`Tax ID: ${company.tax_id}`, 350, billY + 18, { align: 'right', width: 192 });
    }

    // ── Line items table ─────────────────────────────────────────────────────
    const tableTop = Math.max(billDetailY + 30, 360);
    const colDesc = 50;
    const colQty = 310;
    const colPrice = 380;
    const colAmount = 460;
    const tableWidth = 492;

    // Table header
    doc
      .rect(50, tableTop, tableWidth, 24)
      .fill(primaryColor);

    doc
      .fillColor('#FFFFFF')
      .fontSize(10)
      .font('Helvetica-Bold');

    doc.text('DESCRIPTION', colDesc + 5, tableTop + 7);
    doc.text('QTY', colQty, tableTop + 7, { width: 60, align: 'right' });
    doc.text('UNIT PRICE', colPrice, tableTop + 7, { width: 70, align: 'right' });
    doc.text('AMOUNT', colAmount, tableTop + 7, { width: 82, align: 'right' });

    // Rows
    let rowY = tableTop + 24;
    const rowHeight = 24;

    for (let i = 0; i < invoice.items.length; i++) {
      const item = invoice.items[i];
      const bg = i % 2 === 0 ? '#F9FAFB' : '#FFFFFF';

      doc.rect(50, rowY, tableWidth, rowHeight).fill(bg);
      doc
        .fillColor('#111827')
        .fontSize(10)
        .font('Helvetica');

      doc.text(item.description, colDesc + 5, rowY + 7, { width: 245, ellipsis: true });
      doc.text(String(item.quantity), colQty, rowY + 7, { width: 60, align: 'right' });
      doc.text(fmtCurrency(item.unit_price, invoice.currency), colPrice, rowY + 7, { width: 70, align: 'right' });
      doc.text(fmtCurrency(item.amount, invoice.currency), colAmount, rowY + 7, { width: 82, align: 'right' });

      rowY += rowHeight;
    }

    // Bottom border of table
    doc.rect(50, rowY, tableWidth, 1).fill('#D1D5DB');
    rowY += 16;

    // ── Totals ───────────────────────────────────────────────────────────────
    const totalsX = 360;
    const totalsValueX = 460;
    const totalsWidth = 82;

    drawTotalRow(doc, 'Subtotal', fmtCurrency(invoice.subtotal, invoice.currency), totalsX, rowY, totalsValueX, totalsWidth);
    rowY += 20;

    if (invoice.tax_rate > 0) {
      drawTotalRow(doc, `Tax (${invoice.tax_rate}%)`, fmtCurrency(invoice.tax, invoice.currency), totalsX, rowY, totalsValueX, totalsWidth);
      rowY += 20;
    }
    if (invoice.discount > 0) {
      drawTotalRow(doc, 'Discount', `-${fmtCurrency(invoice.discount, invoice.currency)}`, totalsX, rowY, totalsValueX, totalsWidth);
      rowY += 20;
    }

    // Total row highlighted
    doc
      .rect(totalsX - 10, rowY, tableWidth - totalsX + 60, 28)
      .fill(primaryColor);

    doc
      .fillColor('#FFFFFF')
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('TOTAL', totalsX - 5, rowY + 8)
      .text(fmtCurrency(invoice.total, invoice.currency), totalsValueX, rowY + 8, { width: totalsWidth, align: 'right' });

    rowY += 44;

    // ── Notes ────────────────────────────────────────────────────────────────
    if (invoice.notes) {
      doc
        .fillColor(accentColor)
        .fontSize(10)
        .font('Helvetica-Bold')
        .text('NOTES', 50, rowY);
      doc
        .fillColor('#374151')
        .fontSize(10)
        .font('Helvetica')
        .text(invoice.notes, 50, rowY + 16, { width: tableWidth });
    }

    // ── Footer ───────────────────────────────────────────────────────────────
    const footerY = doc.page.height - 60;
    doc
      .rect(0, footerY, doc.page.width, 60)
      .fill(primaryColor);

    doc
      .fillColor('#FFFFFF')
      .fontSize(10)
      .font('Helvetica')
      .text(company.footer_note || 'Thank you for your business!', 50, footerY + 20, {
        align: 'center',
        width: doc.page.width - 100,
      });

    doc.end();
  });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function drawLabelValue(doc, label, value, x, y, labelColor) {
  doc.fillColor(labelColor).fontSize(9).font('Helvetica-Bold').text(`${label}:`, x, y);
  doc.fillColor('#111827').fontSize(10).font('Helvetica').text(value, x + 70, y);
}

function drawTotalRow(doc, label, value, labelX, y, valueX, valueWidth) {
  doc
    .fillColor('#374151')
    .fontSize(10)
    .font('Helvetica')
    .text(label, labelX, y)
    .text(value, valueX, y, { width: valueWidth, align: 'right' });
}

function fmtDate(date) {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  });
}

function fmtCurrency(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(amount || 0);
}

function statusBadgeColor(status) {
  const map = {
    draft: '#6B7280',
    sent: '#2563EB',
    paid: '#16A34A',
    overdue: '#DC2626',
    cancelled: '#9CA3AF',
  };
  return map[status] || '#6B7280';
}

module.exports = { generatePDF };
