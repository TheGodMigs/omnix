/**
 * Client-side search over a small, static index (tools, pages, actions). No network:
 * results appear as you type. Projects join through a server query in M5.
 */
export type SearchGroup = 'Tools' | 'Projects' | 'Pages' | 'Actions';

export type SearchItem = {
  id: string;
  title: string;
  group: SearchGroup;
  /** Extra words that should find this item (categories, synonyms). */
  keywords: readonly string[];
  hint?: string;
};

export const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .trim();

/**
 * Fuzzy match for skipped letters ("dshbrd" → "dashboard"): the letters must appear in
 * order, starting at the beginning of a word, within a short span. Loose subsequences
 * ("home" inside "switcH tO dark theMEe") do not count.
 */
function fuzzyMatch(needle: string, title: string): boolean {
  const maxSpan = needle.length * 2 + 2;
  for (const start of title.matchAll(/(?<![\p{L}\p{N}])\p{L}|(?<![\p{L}\p{N}])\p{N}/gu)) {
    const from = start.index ?? 0;
    if (title[from] !== needle[0]) continue;
    let i = 1;
    for (let j = from + 1; j < title.length && j - from < maxSpan && i < needle.length; j += 1) {
      if (title[j] === needle[i]) i += 1;
    }
    if (i === needle.length) return true;
  }
  return false;
}

/**
 * Scores one query token against an item; 0 means no match. Title matches beat
 * keyword matches; prefixes beat word starts beat substrings beat fuzzy subsequences.
 */
function scoreToken(token: string, title: string, keywords: string[]): number {
  if (title.startsWith(token)) return 100;
  if (title.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(token))) return 80;
  if (title.includes(token)) return 60;
  if (keywords.some((k) => k.startsWith(token))) return 50;
  if (keywords.some((k) => k.includes(token))) return 35;
  if (token.length >= 3 && fuzzyMatch(token, title)) return 20;
  return 0;
}

export function searchItems(query: string, items: readonly SearchItem[], limit = 20): SearchItem[] {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return items.slice(0, limit);
  const scored: Array<{ item: SearchItem; score: number; index: number }> = [];
  items.forEach((item, index) => {
    const title = normalize(item.title);
    const keywords = item.keywords.map(normalize);
    let total = 0;
    for (const token of tokens) {
      const score = scoreToken(token, title, keywords);
      if (score === 0) return; // every token must match
      total += score;
    }
    scored.push({ item, score: total, index });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.item);
}
