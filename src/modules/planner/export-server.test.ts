// @vitest-environment node
import { unzipSync, strFromU8 } from 'fflate';
import { renderPlanDocx, renderPlanPdf } from './export-server';
import { toPlanSections } from './model';

vi.mock('server-only', () => ({}));

const sections = toPlanSections([
  {
    section_key: 'executive_summary',
    content: 'We **groom** dogs → happily, ≈ 5 a day. 日本\n\n1. Launch\n2. Grow',
    locked: false,
    generated_by: 'user',
    updated_at: 't',
  },
  {
    section_key: 'risks',
    content: `- ${'Long risk text '.repeat(400)}`,
    locked: false,
    generated_by: 'user',
    updated_at: 't',
  },
]);

describe('plan exports', () => {
  it('renders a multi-page PDF, replacing characters the fonts lack', async () => {
    const bytes = await renderPlanPdf('Dog van', sections);
    expect(strFromU8(bytes.slice(0, 5))).toBe('%PDF-');
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getTitle()).toBe('Dog van');
  });

  it('renders a Word document with the plan text', async () => {
    const bytes = await renderPlanDocx('Dog van', sections);
    const files = unzipSync(bytes);
    const xml = strFromU8(files['word/document.xml']!);
    expect(xml).toContain('Dog van');
    expect(xml).toContain('Executive summary');
    expect(xml).toContain('groom');
    expect(xml).toContain('not legal, tax or financial advice');
  });
});
