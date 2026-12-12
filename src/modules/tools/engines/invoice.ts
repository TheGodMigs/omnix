import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import { z } from 'zod';

export const INVOICE_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const;

const money = z
  .string()
  .trim()
  .regex(/^\d{1,9}(\.\d{1,2})?$/, 'Use a number like 120 or 49.99.')
  .transform((value) => Math.round(Number(value) * 100));

const quantity = z
  .string()
  .trim()
  .regex(/^\d{1,6}(\.\d{1,2})?$/, 'Use a number like 1 or 1.5.')
  .transform(Number)
  .refine((n) => n > 0, 'Quantity must be more than 0.');

const party = z.object({
  name: z.string().trim().min(1, 'Required.').max(120),
  details: z.string().trim().max(500).default(''),
});

export const invoiceSchema = z.object({
  number: z.string().trim().min(1, 'Required.').max(40),
  issueDate: z.iso.date('Choose a date.'),
  dueDate: z.union([z.iso.date(), z.literal('')]).default(''),
  currency: z.enum(INVOICE_CURRENCIES),
  from: party,
  to: party,
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1, 'Required.').max(200),
        quantity,
        unitPrice: money,
      }),
    )
    .min(1, 'Add at least one item.')
    .max(100),
  taxRate: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.\d{1,3})?$|^100$/, 'Use a percentage from 0 to 100.')
    .transform(Number),
  notes: z.string().trim().max(1000).default(''),
});

export type InvoiceInput = z.input<typeof invoiceSchema>;
export type Invoice = z.output<typeof invoiceSchema>;

/**
 * An invoice as typed so far, saved in projects (autosave keeps unfinished work, so
 * fields are not required here; invoiceSchema still checks them before a PDF is made).
 * Missing or malformed fields read back as their empty value.
 */
const text = (max: number) => z.string().max(max).catch('');
const draftParty = z
  .object({ name: text(120), details: text(500) })
  .catch({ name: '', details: '' });

export const invoiceDraftSchema = z.object({
  number: text(40),
  issueDate: text(10),
  dueDate: text(10),
  currency: z.enum(INVOICE_CURRENCIES).catch('USD'),
  from: draftParty,
  to: draftParty,
  items: z
    .array(
      z.object({ description: text(200), quantity: text(12), unitPrice: text(15) }).catch({
        description: '',
        quantity: '1',
        unitPrice: '',
      }),
    )
    .max(100)
    .catch([]),
  taxRate: text(8),
  notes: text(1000),
});

export type InvoiceDraft = z.output<typeof invoiceDraftSchema>;

export function emptyInvoiceDraft(issueDate: string): InvoiceDraft {
  return {
    number: 'INV-001',
    issueDate,
    dueDate: '',
    currency: 'USD',
    from: { name: '', details: '' },
    to: { name: '', details: '' },
    items: [{ description: '', quantity: '1', unitPrice: '' }],
    taxRate: '0',
    notes: '',
  };
}

/** A readable default title, e.g. "Invoice INV-001 · Acme Ltd". */
export function invoiceTitle(draft: Pick<InvoiceDraft, 'number' | 'to'>): string {
  const parts = [draft.number.trim() ? `Invoice ${draft.number.trim()}` : 'Untitled invoice'];
  if (draft.to.name.trim()) parts.push(draft.to.name.trim());
  return parts.join(' · ').slice(0, 200).trim();
}

/** All amounts in minor units (cents), rounded half away from zero per line. */
export function computeTotals(invoice: Pick<Invoice, 'items' | 'taxRate'>) {
  const lines = invoice.items.map((item) => Math.round(item.quantity * item.unitPrice));
  const subtotal = lines.reduce((sum, value) => sum + value, 0);
  const tax = Math.round((subtotal * invoice.taxRate) / 100);
  return { lines, subtotal, tax, total: subtotal + tax };
}

export function formatMoney(cents: number, currency: Invoice['currency']): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
}

export class InvoiceRenderError extends Error {}

const PAGE = { width: 612, height: 792, margin: 54 }; // US Letter, 0.75in margins
const INK = rgb(0.1, 0.11, 0.13);
const MUTED = rgb(0.42, 0.44, 0.48);
const RULE = rgb(0.86, 0.87, 0.89);

/** Renders the invoice to PDF bytes. Throws InvoiceRenderError for unsupported characters. */
export async function renderInvoicePdf(invoice: Invoice): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Invoice ${invoice.number}`);
  doc.setProducer('OMNIX');
  doc.setCreator('OMNIX invoice generator');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  assertEncodable(invoice, regular);

  const totals = computeTotals(invoice);
  const fmt = (cents: number) => formatMoney(cents, invoice.currency);
  const contentWidth = PAGE.width - PAGE.margin * 2;
  const columns = {
    qty: PAGE.margin + contentWidth * 0.58,
    price: PAGE.margin + contentWidth * 0.72,
    end: PAGE.width - PAGE.margin,
  };

  let page = doc.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - PAGE.margin;

  const text = (
    p: PDFPage,
    value: string,
    x: number,
    yy: number,
    size = 10,
    font = regular,
    color = INK,
  ) => p.drawText(value, { x, y: yy, size, font, color });
  const right = (p: PDFPage, value: string, xEnd: number, yy: number, size = 10, font = regular) =>
    text(p, value, xEnd - font.widthOfTextAtSize(value, size), yy, size, font);

  // Header
  text(page, 'INVOICE', PAGE.margin, y - 20, 22, bold);
  right(page, `No. ${invoice.number}`, columns.end, y - 8, 10, bold);
  right(page, `Issued ${invoice.issueDate}`, columns.end, y - 22, 9);
  if (invoice.dueDate) right(page, `Due ${invoice.dueDate}`, columns.end, y - 36, 9);
  y -= 70;

  // Parties
  const partyBlock = (label: string, who: Invoice['from'], x: number, width: number) => {
    let yy = y;
    text(page, label.toUpperCase(), x, yy, 8, bold, MUTED);
    yy -= 14;
    text(page, who.name, x, yy, 11, bold);
    yy -= 14;
    for (const line of wrap(who.details, regular, 9, width)) {
      text(page, line, x, yy, 9, regular, MUTED);
      yy -= 12;
    }
    return yy;
  };
  const half = contentWidth / 2 - 12;
  y =
    Math.min(
      partyBlock('From', invoice.from, PAGE.margin, half),
      partyBlock('Bill to', invoice.to, PAGE.margin + contentWidth / 2 + 12, half),
    ) - 20;

  // Items
  const tableHeader = () => {
    text(page, 'DESCRIPTION', PAGE.margin, y, 8, bold, MUTED);
    right(page, 'QTY', columns.qty + 30, y, 8, bold);
    right(page, 'UNIT PRICE', columns.price + 60, y, 8, bold);
    right(page, 'AMOUNT', columns.end, y, 8, bold);
    y -= 8;
    page.drawLine({
      start: { x: PAGE.margin, y },
      end: { x: columns.end, y },
      thickness: 0.75,
      color: RULE,
    });
    y -= 16;
  };
  tableHeader();

  invoice.items.forEach((item, index) => {
    const lines = wrap(item.description, regular, 10, columns.qty - PAGE.margin - 16);
    const rowHeight = lines.length * 13 + 8;
    if (y - rowHeight < PAGE.margin + 120) {
      page = doc.addPage([PAGE.width, PAGE.height]);
      y = PAGE.height - PAGE.margin;
      tableHeader();
    }
    lines.forEach((line, i) => text(page, line, PAGE.margin, y - i * 13));
    right(page, formatQuantity(item.quantity), columns.qty + 30, y);
    right(page, fmt(item.unitPrice), columns.price + 60, y);
    right(page, fmt(totals.lines[index] ?? 0), columns.end, y);
    y -= rowHeight;
  });

  // Totals
  page.drawLine({
    start: { x: columns.price - 40, y: y + 4 },
    end: { x: columns.end, y: y + 4 },
    thickness: 0.75,
    color: RULE,
  });
  y -= 10;
  const totalRow = (label: string, value: string, strong = false) => {
    text(
      page,
      label,
      columns.price - 40,
      y,
      strong ? 11 : 10,
      strong ? bold : regular,
      strong ? INK : MUTED,
    );
    right(page, value, columns.end, y, strong ? 11 : 10, strong ? bold : regular);
    y -= strong ? 20 : 16;
  };
  totalRow('Subtotal', fmt(totals.subtotal));
  if (invoice.taxRate > 0) totalRow(`Tax (${invoice.taxRate}%)`, fmt(totals.tax));
  totalRow(`Total (${invoice.currency})`, fmt(totals.total), true);

  if (invoice.notes) {
    y -= 16;
    text(page, 'NOTES', PAGE.margin, y, 8, bold, MUTED);
    y -= 14;
    for (const line of wrap(invoice.notes, regular, 9, contentWidth)) {
      if (y < PAGE.margin) {
        page = doc.addPage([PAGE.width, PAGE.height]);
        y = PAGE.height - PAGE.margin;
      }
      text(page, line, PAGE.margin, y, 9, regular, MUTED);
      y -= 12;
    }
  }

  return doc.save();
}

function formatQuantity(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');
}

/** Greedy word wrap honouring explicit newlines; breaks very long words. */
export function wrap(value: string, font: PDFFont, size: number, width: number): string[] {
  if (!value) return [];
  const out: string[] = [];
  for (const paragraph of value.split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width) {
        let cut = rest.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut -= 1;
        out.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    out.push(line);
  }
  return out;
}

function assertEncodable(invoice: Invoice, font: PDFFont) {
  const fields = [
    invoice.number,
    invoice.from.name,
    invoice.from.details,
    invoice.to.name,
    invoice.to.details,
    invoice.notes,
    ...invoice.items.map((item) => item.description),
  ];
  // The standard PDF fonts cover Latin-1 plus a few typographic marks. Characters outside
  // that set would be dropped silently, so refuse them with a clear message instead.
  const supported = new Set(font.getCharacterSet());
  for (const field of fields) {
    for (const char of field.replace(/\s/g, '')) {
      if (!supported.has(char.codePointAt(0) ?? -1)) {
        throw new InvoiceRenderError(
          `The character “${char}” can’t be used in PDF export yet. Remove it and try again.`,
        );
      }
    }
  }
}
