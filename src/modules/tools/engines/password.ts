export const CHARSETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!#$%&*+-=?@^_~',
} as const;

/** Characters that are easy to misread (l/1/I, O/0) are removed when `avoidAmbiguous` is set. */
const AMBIGUOUS = /[lI1O0o]/g;

export type CharsetName = keyof typeof CHARSETS;
type RandomSource = (array: Uint32Array) => Uint32Array;

const defaultRandom: RandomSource = (array) => crypto.getRandomValues(array);

/** Unbiased integer in [0, max) via rejection sampling. */
export function randomIndex(max: number, random: RandomSource = defaultRandom): number {
  if (!Number.isInteger(max) || max <= 0 || max > 2 ** 32) throw new RangeError('max out of range');
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    const value = random(buffer)[0] ?? 0;
    if (value < limit) return value % max;
  }
}

export type PasswordOptions = {
  length: number;
  sets: CharsetName[];
  avoidAmbiguous: boolean;
};

export function generatePassword(
  options: PasswordOptions,
  random: RandomSource = defaultRandom,
): string {
  if (options.length < 8 || options.length > 128) throw new RangeError('Length must be 8–128.');
  if (options.sets.length === 0) throw new Error('Choose at least one character type.');
  const pools = options.sets.map((name) =>
    options.avoidAmbiguous ? CHARSETS[name].replace(AMBIGUOUS, '') : CHARSETS[name],
  );
  const all = pools.join('');
  // One character from each chosen set, then fill, then shuffle (Fisher–Yates).
  const chars = pools.map((pool) => pool[randomIndex(pool.length, random)] ?? '');
  while (chars.length < options.length) chars.push(all[randomIndex(all.length, random)] ?? '');
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1, random);
    [chars[i], chars[j]] = [chars[j] ?? '', chars[i] ?? ''];
  }
  return chars.join('');
}

/** Entropy in bits from how the password was generated (not guessed from the text). */
export function passwordEntropy(options: PasswordOptions): number {
  const pool = options.sets
    .map((name) =>
      options.avoidAmbiguous ? CHARSETS[name].replace(AMBIGUOUS, '') : CHARSETS[name],
    )
    .join('').length;
  return pool > 0 ? options.length * Math.log2(pool) : 0;
}

export function strengthLabel(bits: number): 'Weak' | 'Fair' | 'Strong' | 'Very strong' {
  if (bits < 50) return 'Weak';
  if (bits < 70) return 'Fair';
  if (bits < 100) return 'Strong';
  return 'Very strong';
}
