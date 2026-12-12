import { PLAN_SECTIONS } from './sections';
import type { PlanSection } from './model';

/** Shown on every export: the content is AI-assisted and not professional advice. */
export const AI_DISCLAIMER =
  'Drafted with AI assistance in OMNIX and edited by the author. This is not legal, tax or financial advice; check important facts and figures before relying on them.';

/** The whole plan as one Markdown document (sections in order, empty ones left out). */
export function planToMarkdown(title: string, sections: PlanSection[]): string {
  const byKey = new Map(sections.map((s) => [s.key, s]));
  const parts = [`# ${title}`, `_${AI_DISCLAIMER}_`];
  for (const def of PLAN_SECTIONS) {
    const content = byKey.get(def.key)?.content.trim();
    if (content) parts.push(`## ${def.title}`, content);
  }
  return `${parts.join('\n\n')}\n`;
}

/**
 * A small Markdown reader for PDF and DOCX export. It understands what the planner writes
 * (headings, bullet and numbered lists, paragraphs, bold) and degrades anything else to
 * plain text, so nothing is lost.
 */
export type Block =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'bullet'; text: string }
  | { type: 'numbered'; marker: string; text: string }
  | { type: 'paragraph'; text: string };

export function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line) || /^\|?\s*:?-{3,}/.test(line)) {
      flush();
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    const bullet = /^[-*+]\s+(.*)$/.exec(line);
    const numbered = /^(\d+)[.)]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = Math.min(3, heading[1]!.length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: heading[2]!.replace(/#+$/, '').trim() });
    } else if (bullet) {
      flush();
      blocks.push({ type: 'bullet', text: bullet[1]! });
    } else if (numbered) {
      flush();
      blocks.push({ type: 'numbered', marker: `${numbered[1]}.`, text: numbered[2]! });
    } else if (line.startsWith('|')) {
      // Table rows become plain lines: "a · b · c".
      flush();
      const cells = line
        .split('|')
        .map((c) => c.trim())
        .filter(Boolean);
      blocks.push({ type: 'paragraph', text: cells.join(' · ') });
    } else {
      paragraph.push(line.replace(/^>\s?/, ''));
    }
  }
  flush();
  return blocks;
}

export type Run = { text: string; bold: boolean };

/** Inline text as runs: **bold** kept, links shown as "text (url)", other marks removed. */
export function parseInline(text: string): Run[] {
  const plain = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1 ($2)')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(^|[^\w*])[*_]([^*_]+)[*_](?=[^\w*]|$)/g, '$1$2');
  const runs: Run[] = [];
  const pattern = /\*\*([^*]+)\*\*|__([^_]+)__/g;
  let last = 0;
  for (const match of plain.matchAll(pattern)) {
    if (match.index > last) runs.push({ text: plain.slice(last, match.index), bold: false });
    runs.push({ text: match[1] ?? match[2] ?? '', bold: true });
    last = match.index + match[0].length;
  }
  if (last < plain.length) runs.push({ text: plain.slice(last), bold: false });
  return runs.filter((r) => r.text.length > 0);
}

/** The plan as blocks, with a title, the disclaimer and one heading per section. */
export function planToBlocks(title: string, sections: PlanSection[]): Block[] {
  return parseBlocks(planToMarkdown(title, sections));
}

/** A safe file name for downloads. */
export const exportFileName = (title: string, extension: string) =>
  `${
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'business-plan'
  }.${extension}`;
