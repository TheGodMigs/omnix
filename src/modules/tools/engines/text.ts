export type TextStats = {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  /** Minutes at 238 words/min (average adult silent reading, Brysbaert 2019). */
  readingMinutes: number;
  /** Minutes at 183 words/min (average speaking pace for presentations). */
  speakingMinutes: number;
};

const segmenterFor = (granularity: 'word' | 'sentence' | 'grapheme') =>
  new Intl.Segmenter(undefined, { granularity });

export function analyzeText(text: string): TextStats {
  const wordSegments = [...segmenterFor('word').segment(text)].filter((s) => s.isWordLike);
  const words = wordSegments.length;
  const characters = [...segmenterFor('grapheme').segment(text)].length;
  const charactersNoSpaces = [...segmenterFor('grapheme').segment(text.replace(/\s+/g, ''))].length;
  const sentences = [...segmenterFor('sentence').segment(text)].filter((s) =>
    /[\p{L}\p{N}]/u.test(s.segment),
  ).length;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length;
  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    readingMinutes: words / 238,
    speakingMinutes: words / 183,
  };
}

export function formatDuration(minutes: number): string {
  if (minutes === 0) return '0 sec';
  const totalSeconds = Math.max(1, Math.round(minutes * 60));
  if (totalSeconds < 60) return `${totalSeconds} sec`;
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return s === 0 ? `${m} min` : `${m} min ${s} sec`;
}

export const CASES = {
  sentence: 'Sentence case',
  title: 'Title Case',
  lower: 'lower case',
  upper: 'UPPER CASE',
  camel: 'camelCase',
  pascal: 'PascalCase',
  snake: 'snake_case',
  kebab: 'kebab-case',
  constant: 'CONSTANT_CASE',
  slug: 'URL slug',
} as const;

export type CaseName = keyof typeof CASES;

const MINOR_WORDS = new Set([
  'a',
  'an',
  'and',
  'as',
  'at',
  'but',
  'by',
  'for',
  'in',
  'nor',
  'of',
  'on',
  'or',
  'so',
  'the',
  'to',
  'up',
  'yet',
]);

/** Splits identifiers and prose into words: "helloWorld_foo-bar" → hello, World, foo, bar. */
export function splitWords(text: string): string[] {
  return text
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

export function convertCase(text: string, to: CaseName): string {
  switch (to) {
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'sentence':
      return text
        .toLowerCase()
        .replace(
          /(^\s*|[.!?]\s+)(\p{L})/gu,
          (_, lead: string, letter: string) => lead + letter.toUpperCase(),
        );
    case 'title':
      return text.replace(/\p{L}[\p{L}\p{N}'’]*/gu, (word, offset: number) => {
        const lower = word.toLowerCase();
        return offset > 0 && MINOR_WORDS.has(lower) ? lower : cap(word);
      });
    case 'camel': {
      const [first = '', ...rest] = splitWords(text);
      return first.toLowerCase() + rest.map(cap).join('');
    }
    case 'pascal':
      return splitWords(text).map(cap).join('');
    case 'snake':
      return splitWords(text)
        .map((w) => w.toLowerCase())
        .join('_');
    case 'kebab':
      return splitWords(text)
        .map((w) => w.toLowerCase())
        .join('-');
    case 'constant':
      return splitWords(text)
        .map((w) => w.toUpperCase())
        .join('_');
    case 'slug':
      return slugify(text);
  }
}

/** ASCII URL slug: strips accents, lowercases, joins with hyphens. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[øØ]/g, 'o')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
