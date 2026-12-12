// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';
import {
  computeTotals,
  emptyInvoiceDraft,
  invoiceDraftSchema,
  invoiceTitle,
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

describe('invoice drafts (saved in projects)', () => {
  it('keeps unfinished work and reads missing or malformed fields as empty', () => {
    const draft = invoiceDraftSchema.parse({
      number: 'INV-9',
      currency: 'JPY',
      to: 'not an object',
      items: [{ description: 'Design', quantity: '2', unitPrice: '' }, 42],
    });
    expect(draft.number).toBe('INV-9');
    expect(draft.currency).toBe('USD');
    expect(draft.to).toEqual({ name: '', details: '' });
    expect(draft.items).toEqual([
      { description: 'Design', quantity: '2', unitPrice: '' },
      { description: '', quantity: '1', unitPrice: '' },
    ]);
    expect(draft.notes).toBe('');
  });

  it('refuses oversized fields and item lists', () => {
    expect(invoiceDraftSchema.parse({ notes: 'x'.repeat(1001) }).notes).toBe('');
    const items = Array.from({ length: 101 }, () => ({
      description: '',
      quantity: '1',
      unitPrice: '',
    }));
    expect(invoiceDraftSchema.parse({ items }).items).toEqual([]);
  });

  it('round-trips an empty draft unchanged', () => {
    const empty = emptyInvoiceDraft('2026-12-11');
    expect(invoiceDraftSchema.parse(empty)).toEqual(empty);
  });

  it('builds a readable title', () => {
    expect(invoiceTitle({ number: ' INV-7 ', to: { name: 'Acme Ltd', details: '' } })).toBe(
      'Invoice INV-7 · Acme Ltd',
    );
    expect(invoiceTitle({ number: '', to: { name: '', details: '' } })).toBe('Untitled invoice');
  });
});
