import {
  AI_DISCLAIMER,
  exportFileName,
  parseBlocks,
  parseInline,
  planToMarkdown,
} from './markdown';
import { toPlanSections } from './model';

const sections = toPlanSections([
  {
    section_key: 'risks',
    content: '- Weather\n- Fuel costs',
    locked: false,
    generated_by: 'ai:anthropic/claude-haiku-5-5@planner.section@1',
    updated_at: 't',
  },
  {
    section_key: 'executive_summary',
    content: 'We groom dogs.',
    locked: true,
    generated_by: 'user',
    updated_at: 't',
  },
  {
    section_key: 'unknown',
    content: 'ignored',
    locked: false,
    generated_by: null,
    updated_at: 't',
  },
]);

describe('planToMarkdown', () => {
  it('writes the title, the disclaimer and written sections in plan order', () => {
    expect(planToMarkdown('Dog van', sections)).toBe(
      `# Dog van\n\n_${AI_DISCLAIMER}_\n\n## Executive summary\n\nWe groom dogs.\n\n## Risks\n\n- Weather\n- Fuel costs\n`,
    );
  });
});

describe('toPlanSections', () => {
  it('lists every section once, in order, with its source', () => {
    expect(sections).toHaveLength(10);
    expect(sections[0]).toMatchObject({ key: 'executive_summary', locked: true, source: 'user' });
    expect(sections.find((s) => s.key === 'risks')?.source).toBe('ai');
    expect(sections.find((s) => s.key === 'market')).toMatchObject({
      content: '',
      source: null,
      updatedAt: null,
    });
  });
});

describe('parseBlocks', () => {
  it('reads headings, lists, tables and paragraphs', () => {
    expect(
      parseBlocks(
        '# Title\n\nFirst line\ncontinues.\n\n### Sub ##\n- one\n* two\n1. first\n2) second\n| a | b |\n|---|---|\n| 1 | 2 |\n---\n> quoted',
      ),
    ).toEqual([
      { type: 'heading', level: 1, text: 'Title' },
      { type: 'paragraph', text: 'First line continues.' },
      { type: 'heading', level: 3, text: 'Sub' },
      { type: 'bullet', text: 'one' },
      { type: 'bullet', text: 'two' },
      { type: 'numbered', marker: '1.', text: 'first' },
      { type: 'numbered', marker: '2.', text: 'second' },
      { type: 'paragraph', text: 'a · b' },
      { type: 'paragraph', text: '1 · 2' },
      { type: 'paragraph', text: 'quoted' },
    ]);
  });
});

describe('parseInline', () => {
  it('keeps bold, shows links and drops other marks', () => {
    expect(parseInline('A **bold** move, _quietly_, see [docs](https://x.y) and `code`')).toEqual([
      { text: 'A ', bold: false },
      { text: 'bold', bold: true },
      { text: ' move, quietly, see docs (https://x.y) and code', bold: false },
    ]);
  });
});

describe('exportFileName', () => {
  it('makes a safe file name', () => {
    expect(exportFileName('My Plan: 2027!', 'pdf')).toBe('my-plan-2027.pdf');
    expect(exportFileName('***', 'md')).toBe('business-plan.md');
  });
});
