import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib';

export class PdfToolError extends Error {}

async function load(bytes: ArrayBuffer | Uint8Array, label: string): Promise<PDFDocument> {
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (error) {
    if (error instanceof EncryptedPDFError) {
      throw new PdfToolError(`${label} is password-protected. Remove the password and try again.`);
    }
    throw new PdfToolError(`${label} isn’t a readable PDF.`);
  }
}

export async function pageCount(bytes: ArrayBuffer): Promise<number> {
  return (await load(bytes, 'This file')).getPageCount();
}

/** Merges PDFs in the given order into a new document. */
export async function mergePdfs(inputs: ArrayBuffer[]): Promise<Uint8Array> {
  if (inputs.length < 2) throw new PdfToolError('Add at least two PDFs to merge.');
  const output = await PDFDocument.create();
  for (const [index, bytes] of inputs.entries()) {
    const source = await load(bytes, `File ${index + 1}`);
    const pages = await output.copyPages(source, source.getPageIndices());
    for (const page of pages) output.addPage(page);
  }
  return output.save();
}

export type PageRange = { start: number; end: number };

/**
 * Parses "1-3, 5, 8-" (1-based, inclusive; open ends run to the last page).
 * Throws PdfToolError with a readable message on any invalid part.
 */
export function parsePageRanges(spec: string, totalPages: number): PageRange[] {
  const parts = spec
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) throw new PdfToolError('Enter at least one page or range, like 1-3, 5.');
  return parts.map((part) => {
    const match = /^(\d+)?\s*(-)?\s*(\d+)?$/.exec(part);
    if (!match || (!match[1] && !match[3]))
      throw new PdfToolError(`“${part}” isn’t a page or range.`);
    const start = match[1] ? Number(match[1]) : 1;
    const end = match[2] ? (match[3] ? Number(match[3]) : totalPages) : start;
    if (start < 1 || end < 1) throw new PdfToolError('Pages start at 1.');
    if (start > end) throw new PdfToolError(`“${part}” runs backwards.`);
    if (end > totalPages) {
      throw new PdfToolError(`“${part}” goes past the last page (${totalPages}).`);
    }
    return { start, end };
  });
}

/** One new PDF containing the requested ranges, in the order given. */
export async function extractPages(bytes: ArrayBuffer, spec: string): Promise<Uint8Array> {
  const source = await load(bytes, 'This file');
  const ranges = parsePageRanges(spec, source.getPageCount());
  const indices = ranges.flatMap(({ start, end }) =>
    Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i),
  );
  const output = await PDFDocument.create();
  for (const page of await output.copyPages(source, indices)) output.addPage(page);
  return output.save();
}

/** Every page as its own PDF. */
export async function splitEveryPage(bytes: ArrayBuffer): Promise<Uint8Array[]> {
  const source = await load(bytes, 'This file');
  const outputs: Uint8Array[] = [];
  for (const index of source.getPageIndices()) {
    const output = await PDFDocument.create();
    const [page] = await output.copyPages(source, [index]);
    if (page) output.addPage(page);
    outputs.push(await output.save());
  }
  return outputs;
}
