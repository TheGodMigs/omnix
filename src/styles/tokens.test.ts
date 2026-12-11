import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Verifies WCAG 2.2 AA contrast for token pairs in both themes by parsing tokens.css,
 * converting OKLCH → sRGB, and computing relative luminance.
 */
type Oklch = [number, number, number];

const css = readFileSync(join(process.cwd(), 'src/styles/tokens.css'), 'utf8');
const tokenPattern =
  /--([\w-]+):\s*light-dark\(oklch\(([\d.]+) ([\d.]+) ([\d.]+)\),\s*oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)\)/g;

const tokens: Record<string, { light: Oklch; dark: Oklch }> = {};
for (const m of css.matchAll(tokenPattern)) {
  const n = m.slice(2).map(Number) as number[];
  tokens[m[1]!] = {
    light: [n[0]!, n[1]!, n[2]!],
    dark: [n[3]!, n[4]!, n[5]!],
  };
}

function luminance([L, C, H]: Oklch): number {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const r = clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}

function contrast(a: Oklch, b: Oklch): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const BACKGROUNDS = ['bg', 'surface', 'surface-raised'];
const PAIRS: Array<{ fg: string; bgs: string[]; min: number; why: string }> = [
  { fg: 'text', bgs: BACKGROUNDS, min: 4.5, why: 'body text' },
  { fg: 'text-muted', bgs: BACKGROUNDS, min: 4.5, why: 'secondary text' },
  { fg: 'text-faint', bgs: ['bg', 'surface'], min: 3, why: 'non-essential text' },
  { fg: 'accent', bgs: BACKGROUNDS, min: 3, why: 'focus rings, icons, UI' },
  { fg: 'accent-fg', bgs: ['accent'], min: 4.5, why: 'text on primary buttons' },
  { fg: 'success', bgs: ['bg', 'surface'], min: 4.5, why: 'status text' },
  { fg: 'warning', bgs: ['bg', 'surface'], min: 4.5, why: 'status text' },
  { fg: 'danger', bgs: ['bg', 'surface'], min: 3, why: 'status icons, borders' },
];

describe('design token contrast', () => {
  it('parses every token used in contrast checks', () => {
    const needed = new Set(PAIRS.flatMap((p) => [p.fg, ...p.bgs]));
    for (const name of needed) expect(tokens, name).toHaveProperty(name);
  });

  for (const mode of ['light', 'dark'] as const) {
    for (const { fg, bgs, min, why } of PAIRS) {
      for (const bg of bgs) {
        it(`${mode}: ${fg} on ${bg} ≥ ${min}:1 (${why})`, () => {
          const ratio = contrast(tokens[fg]![mode], tokens[bg]![mode]);
          expect(ratio, `${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(min);
        });
      }
    }
  }
});
