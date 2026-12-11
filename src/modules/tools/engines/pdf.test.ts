// @vitest-environment node
import { PDFDocument } from '@cantoo/pdf-lib';
import {
  extractPages,
  mergePdfs,
  PdfToolError,
  pageCount,
  parsePageRanges,
  splitEveryPage,
} from './pdf';

async function makePdf(pages: number, width = 200): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i += 1) doc.addPage([width + i, 300]);
  const bytes = await doc.save();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const widths = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).getPages().map((p) => Math.round(p.getWidth()));

describe('parsePageRanges', () => {
  it('parses single pages, ranges and open ends', () => {
    expect(parsePageRanges('1-3, 5, 8-', 10)).toEqual([
      { start: 1, end: 3 },
      { start: 5, end: 5 },
      { start: 8, end: 10 },
    ]);
    expect(parsePageRanges('-2', 5)).toEqual([{ start: 1, end: 2 }]);
  });

  it.each([
    ['', 'Enter at least one page'],
    ['0', 'Pages start at 1'],
    ['5-2', 'runs backwards'],
    ['11', 'past the last page (10)'],
    ['abc', 'isn’t a page or range'],
    ['1--3', 'isn’t a page or range'],
  ])('rejects %j', (spec, message) => {
    expect(() => parsePageRanges(spec, 10)).toThrow(message);
  });
});

describe('PDF engine', () => {
  it('merges documents in order', async () => {
    const merged = await mergePdfs([await makePdf(2, 100), await makePdf(1, 500)]);
    expect(await widths(merged)).toEqual([100, 101, 500]);
  });

  it('needs at least two files to merge', async () => {
    await expect(mergePdfs([await makePdf(1)])).rejects.toBeInstanceOf(PdfToolError);
  });

  it('extracts and reorders pages', async () => {
    const out = await extractPages(await makePdf(5, 100), '3, 1-2');
    expect(await widths(out)).toEqual([102, 100, 101]);
  });

  it('splits every page into its own document', async () => {
    const parts = await splitEveryPage(await makePdf(3, 100));
    expect(parts).toHaveLength(3);
    expect(await widths(parts[2]!)).toEqual([102]);
  });

  it('counts pages', async () => {
    expect(await pageCount(await makePdf(4))).toBe(4);
  });

  it('gives a readable error for files that are not PDFs', async () => {
    const notPdf = new TextEncoder().encode('hello').buffer as ArrayBuffer;
    await expect(pageCount(notPdf)).rejects.toThrow('isn’t a readable PDF');
  });
});
