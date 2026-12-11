// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';
import {
  computeTotals,
  formatMoney,
  InvoiceRenderError,
  invoiceSchema,
  renderInvoicePdf,
  type InvoiceInput,
} from './invoice';

const base: InvoiceInput = {
  number: 'INV-7',
  issueDate: '2026-12-11',
  dueDate: '',
  currency: 'USD',
  from: { name: 'Studio Ada', details: '1 Main St\nSpringfield' },
  to: { name: 'Client Co', details: '' },
  items: [
    { description: 'Design', quantity: '2', unitPrice: '150' },
    { description: 'Hosting', quantity: '1.5', unitPrice: '9.99' },
  ],
  taxRate: '8.25',
  notes: 'Thanks!',
};

describe('invoice schema', () => {
  it('converts money to cents and quantities to numbers', () => {
    const invoice = invoiceSchema.parse(base);
    expect(invoice.items[1]).toEqual({ description: 'Hosting', quantity: 1.5, unitPrice: 999 });
    expect(invoice.taxRate).toBe(8.25);
  });

  it.each([
    [{ items: [] }, 'items'],
    [{ items: [{ description: 'x', quantity: '0', unitPrice: '1' }] }, 'items.0.quantity'],
    [{ items: [{ description: 'x', quantity: '1', unitPrice: '1.999' }] }, 'items.0.unitPrice'],
    [{ taxRate: '101' }, 'taxRate'],
    [{ number: ' ' }, 'number'],
    [{ issueDate: '2026-13-01' }, 'issueDate'],
  ])('rejects invalid input %#', (patch, path) => {
    const result = invoiceSchema.safeParse({ ...base, ...patch });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join('.'))).toContain(path);
  });
});

describe('computeTotals', () => {
  it('rounds each line, then tax on the subtotal', () => {
    const totals = computeTotals(invoiceSchema.parse(base));
    // 2 × 150.00 = 300.00; 1.5 × 9.99 = 14.985 → 14.99 (half away from zero)
    expect(totals.lines).toEqual([30000, 1499]);
    expect(totals.subtotal).toBe(31499);
    expect(totals.tax).toBe(2599); // 8.25% of 314.99 = 25.987 → 25.99
    expect(totals.total).toBe(34098);
    expect(formatMoney(totals.total, 'USD')).toBe('$340.98');
    expect(formatMoney(100, 'EUR')).toBe('€1.00');
  });
});

describe('renderInvoicePdf', () => {
  it('produces a titled one-page PDF', async () => {
    const bytes = await renderInvoicePdf(invoiceSchema.parse(base));
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toBe('Invoice INV-7');
  });

  it('adds pages for long invoices', async () => {
    const items = Array.from({ length: 60 }, (_, i) => ({
      description: `Line ${i + 1}`,
      quantity: '1',
      unitPrice: '1',
    }));
    const doc = await PDFDocument.load(
      await renderInvoicePdf(invoiceSchema.parse({ ...base, items })),
    );
    expect(doc.getPageCount()).toBeGreaterThan(1);
  });

  it('explains characters the PDF font cannot show', async () => {
    const invoice = invoiceSchema.parse({ ...base, to: { name: '株式会社', details: '' } });
    await expect(renderInvoicePdf(invoice)).rejects.toBeInstanceOf(InvoiceRenderError);
  });
});

describe('renderInvoicePdf character support', () => {
  it('accepts accented Latin text and typographic marks', async () => {
    const invoice = invoiceSchema.parse({
      ...base,
      to: { name: 'Café Müller – “Zoë”', details: 'Straße 5, Malmö' },
      notes: 'Merci • €100 paid',
    });
    await expect(renderInvoicePdf(invoice)).resolves.toBeInstanceOf(Uint8Array);
  });
});
