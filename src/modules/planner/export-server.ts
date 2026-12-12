import 'server-only';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { parseInline, planToBlocks, type Block, type Run } from './markdown';
import type { PlanSection } from './model';

/*
 * Pro exports (PRODUCT §6). Rendered on the server from the user's own saved plan: no file is
 * uploaded, and the route checks the Pro entitlement before calling these.
 */

const PAGE = { width: 612, height: 792, margin: 60 }; // US Letter
const INK = rgb(0.1, 0.11, 0.13);
const MUTED = rgb(0.42, 0.44, 0.48);

/** Typographic characters the standard fonts lack, mapped to close equivalents. */
const REPLACEMENTS: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '≥': '>=',
  '≤': '<=',
  '≈': '~',
  '✓': 'v',
  '✔': 'v',
  '✗': 'x',
  '−': '-',
  ' ': ' ',
  ' ': ' ',
  ' ': ' ',
};

function encodable(font: PDFFont): (text: string) => string {
  const supported = new Set(font.getCharacterSet());
  return (text) =>
    Array.from(text, (char) => {
      const mapped = REPLACEMENTS[char] ?? char;
      return Array.from(mapped)
        .map((c) => (supported.has(c.codePointAt(0) ?? -1) ? c : '?'))
        .join('');
    }).join('');
}

type Style = { size: number; lineHeight: number; before: number; after: number; color: typeof INK };

const STYLES: Record<string, Style> = {
  h1: { size: 22, lineHeight: 28, before: 0, after: 10, color: INK },
  h2: { size: 15, lineHeight: 20, before: 18, after: 6, color: INK },
  h3: { size: 12, lineHeight: 16, before: 12, after: 4, color: INK },
  body: { size: 10.5, lineHeight: 15, before: 0, after: 8, color: INK },
  list: { size: 10.5, lineHeight: 15, before: 0, after: 3, color: INK },
  note: { size: 9, lineHeight: 13, before: 0, after: 10, color: MUTED },
};

export async function renderPlanPdf(title: string, sections: PlanSection[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setProducer('OMNIX');
  doc.setCreator('OMNIX business planner');
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const clean = encodable(regular);
  const width = PAGE.width - PAGE.margin * 2;

  let page: PDFPage = doc.addPage([PAGE.width, PAGE.height]);
  let y = PAGE.height - PAGE.margin;
  const ensure = (height: number) => {
    if (y - height < PAGE.margin) {
      page = doc.addPage([PAGE.width, PAGE.height]);
      y = PAGE.height - PAGE.margin;
    }
  };

  const draw = (runs: Run[], style: Style, indent = 0, prefix?: string) => {
    // Words carry their own font so bold text wraps correctly.
    const words = runs.flatMap((run) =>
      clean(run.text)
        .split(/(\s+)/)
        .filter((w) => w.length > 0)
        .map((w) => ({ text: w, font: run.bold ? bold : regular })),
    );
    const lines: Array<typeof words> = [];
    let line: typeof words = [];
    let lineWidth = 0;
    const available = width - indent;
    for (const word of words) {
      const w = word.font.widthOfTextAtSize(word.text, style.size);
      const isSpace = /^\s+$/.test(word.text);
      if (isSpace && line.length === 0) continue;
      if (!isSpace && lineWidth + w > available && line.length > 0) {
        while (line.length && /^\s+$/.test(line.at(-1)!.text)) line.pop();
        lines.push(line);
        line = [];
        lineWidth = 0;
      }
      line.push(word);
      lineWidth += w;
    }
    if (line.length) lines.push(line);

    y -= style.before;
    for (const [i, current] of lines.entries()) {
      ensure(style.lineHeight);
      y -= style.lineHeight;
      if (i === 0 && prefix) {
        page.drawText(prefix, {
          x: PAGE.margin + indent - 14,
          y,
          size: style.size,
          font: regular,
          color: style.color,
        });
      }
      let x = PAGE.margin + indent;
      for (const word of current) {
        page.drawText(word.text, { x, y, size: style.size, font: word.font, color: style.color });
        x += word.font.widthOfTextAtSize(word.text, style.size);
      }
    }
    y -= style.after;
  };

  const blocks = planToBlocks(title, sections);
  for (const [index, block] of blocks.entries()) {
    if (block.type === 'heading') {
      const style = block.level === 1 ? STYLES.h1! : block.level === 2 ? STYLES.h2! : STYLES.h3!;
      ensure(style.before + style.lineHeight * 2); // keep a heading with its first line
      draw([{ text: block.text.replace(/\*\*/g, ''), bold: true }], style);
    } else if (block.type === 'bullet') {
      draw(parseInline(block.text), STYLES.list!, 14, '•');
    } else if (block.type === 'numbered') {
      draw(parseInline(block.text), STYLES.list!, 14, block.marker);
    } else {
      // The disclaimer directly under the title is set smaller and muted.
      const style = index === 1 ? STYLES.note! : STYLES.body!;
      draw(parseInline(block.text), style);
    }
  }
  return doc.save();
}

function docxRuns(runs: Run[]): TextRun[] {
  return runs.map((run) => new TextRun({ text: run.text, bold: run.bold }));
}

function docxParagraph(block: Block, index: number): Paragraph {
  switch (block.type) {
    case 'heading':
      return new Paragraph({
        heading:
          block.level === 1
            ? HeadingLevel.TITLE
            : block.level === 2
              ? HeadingLevel.HEADING_1
              : HeadingLevel.HEADING_2,
        children: [new TextRun({ text: block.text.replace(/\*\*/g, '') })],
      });
    case 'bullet':
      return new Paragraph({ bullet: { level: 0 }, children: docxRuns(parseInline(block.text)) });
    case 'numbered':
      // The model's own numbers are kept, so lists restart in each section.
      return new Paragraph({
        indent: { left: 360, hanging: 360 },
        children: [
          new TextRun({ text: `${block.marker}\t` }),
          ...docxRuns(parseInline(block.text)),
        ],
      });
    default:
      return new Paragraph({
        children:
          index === 1
            ? parseInline(block.text).map(
                (r) => new TextRun({ text: r.text, italics: true, size: 18 }),
              )
            : docxRuns(parseInline(block.text)),
      });
  }
}

export async function renderPlanDocx(title: string, sections: PlanSection[]): Promise<Uint8Array> {
  const blocks = planToBlocks(title, sections);
  const doc = new Document({
    title,
    creator: 'OMNIX',
    description: 'Business plan',
    sections: [{ children: blocks.map((block, i) => docxParagraph(block, i)) }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
