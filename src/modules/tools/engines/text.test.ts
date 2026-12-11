import { analyzeText, convertCase, formatDuration, slugify, splitWords } from './text';

describe('analyzeText', () => {
  it('counts words, characters, sentences and paragraphs', () => {
    const stats = analyzeText('Hello world. How are you?\n\nFine, thanks!');
    expect(stats).toMatchObject({ words: 7, sentences: 3, paragraphs: 2 });
    expect(stats.characters).toBe(40);
    expect(stats.charactersNoSpaces).toBe(33);
  });

  it('counts emoji and accents as single characters', () => {
    expect(analyzeText('café 👍🏽').characters).toBe(6);
  });

  it('handles empty text', () => {
    expect(analyzeText('   ')).toMatchObject({ words: 0, sentences: 0, paragraphs: 0 });
  });

  it('formats durations', () => {
    expect(formatDuration(0)).toBe('0 sec');
    expect(formatDuration(0.25)).toBe('15 sec');
    expect(formatDuration(2.5)).toBe('2 min 30 sec');
  });
});

describe('case conversion', () => {
  const input = 'the quick brown_fox jumpsOver HTTPServer';
  it('splits words across separators and camel humps', () => {
    expect(splitWords(input)).toEqual([
      'the',
      'quick',
      'brown',
      'fox',
      'jumps',
      'Over',
      'HTTP',
      'Server',
    ]);
  });

  it.each([
    ['camel', 'theQuickBrownFoxJumpsOverHttpServer'],
    ['pascal', 'TheQuickBrownFoxJumpsOverHttpServer'],
    ['snake', 'the_quick_brown_fox_jumps_over_http_server'],
    ['kebab', 'the-quick-brown-fox-jumps-over-http-server'],
    ['constant', 'THE_QUICK_BROWN_FOX_JUMPS_OVER_HTTP_SERVER'],
  ] as const)('%s', (to, expected) => {
    expect(convertCase(input, to)).toBe(expected);
  });

  it('title-cases prose but keeps minor words lower', () => {
    expect(convertCase('the lord of the rings', 'title')).toBe('The Lord of the Rings');
  });

  it('sentence-cases each sentence', () => {
    expect(convertCase('HELLO THERE. how ARE you?', 'sentence')).toBe('Hello there. How are you?');
  });

  it('slugifies to ASCII', () => {
    expect(slugify('  Crème Brûlée & Straße!  ')).toBe('creme-brulee-and-strasse');
    expect(convertCase('Hello, World', 'slug')).toBe('hello-world');
  });
});
