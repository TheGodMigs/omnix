import { TOOLS } from '@/modules/tools/registry';
import { searchItems, type SearchItem } from './search';

const items: SearchItem[] = [
  { id: 'page:dashboard', title: 'Dashboard', group: 'Pages', keywords: ['home'] },
  { id: 'tool:merge-pdf', title: 'Merge PDFs', group: 'Tools', keywords: ['pdf', 'combine'] },
  {
    id: 'tool:split-pdf',
    title: 'Split PDF',
    group: 'Tools',
    keywords: ['pdf', 'extract', 'pages'],
  },
  {
    id: 'tool:contrast',
    title: 'Colour contrast checker',
    group: 'Tools',
    keywords: ['color', 'wcag'],
  },
  {
    id: 'action:dark',
    title: 'Switch to dark theme',
    group: 'Actions',
    keywords: ['theme', 'night'],
  },
];

const ids = (q: string) => searchItems(q, items).map((i) => i.id);

describe('searchItems', () => {
  it('returns everything for an empty query', () => {
    expect(ids('  ')).toHaveLength(items.length);
  });

  it('ranks title prefixes above keyword matches', () => {
    expect(ids('split')[0]).toBe('tool:split-pdf');
    expect(ids('pdf')).toHaveLength(2);
    expect(ids('merge')[0]).toBe('tool:merge-pdf');
  });

  it('matches synonyms, accents and case', () => {
    expect(ids('COLOR')).toEqual(['tool:contrast']);
    expect(ids('colöur')).toEqual(['tool:contrast']);
    expect(ids('night')).toEqual(['action:dark']);
    expect(ids('home')).toEqual(['page:dashboard']);
  });

  it('requires every word to match', () => {
    expect(ids('pdf merge')).toEqual(['tool:merge-pdf']);
    expect(ids('pdf zebra')).toEqual([]);
  });

  it('tolerates skipped letters (fuzzy) for longer words', () => {
    expect(ids('dshbrd')).toEqual(['page:dashboard']);
    expect(ids('ds')).toEqual([]);
  });

  it('answers well within the 150 ms budget (p95)', () => {
    const index: SearchItem[] = Array.from({ length: 50 }, (_, n) =>
      TOOLS.map((t) => ({
        id: `${t.slug}-${n}`,
        title: t.name,
        group: 'Tools' as const,
        keywords: t.keywords,
      })),
    ).flat(); // ~550 items, 50× today's index
    const timings: number[] = [];
    for (const q of ['p', 'pdf', 'image conv', 'json', 'pass gen', 'zzz', 'qr wifi', 'unit']) {
      for (let i = 0; i < 25; i += 1) {
        const start = performance.now();
        searchItems(q, index);
        timings.push(performance.now() - start);
      }
    }
    timings.sort((a, b) => a - b);
    expect(timings[Math.floor(timings.length * 0.95)]).toBeLessThan(150);
  });
});
