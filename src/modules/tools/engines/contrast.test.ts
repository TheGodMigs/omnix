import { contrastRatio, formatRatio, parseColor, toHex, wcag } from './contrast';

describe('contrast', () => {
  it('parses hex and rgb colours', () => {
    expect(parseColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseColor('1F2937')).toEqual({ r: 31, g: 41, b: 55 });
    expect(parseColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30 });
    expect(parseColor('rgb(10 20 30)')).toEqual({ r: 10, g: 20, b: 30 });
    expect(parseColor('rgb(300, 0, 0)')).toBeNull();
    expect(parseColor('#ggg')).toBeNull();
    expect(toHex({ r: 1, g: 2, b: 255 })).toBe('#0102ff');
  });

  it('matches the WCAG reference values', () => {
    const black = parseColor('#000')!;
    const white = parseColor('#fff')!;
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBe(1);
    // #767676 on white is the classic minimum AA grey (4.54:1)
    expect(contrastRatio(parseColor('#767676')!, white)).toBeCloseTo(4.54, 2);
  });

  it('applies thresholds to the unrounded ratio and never rounds up in display', () => {
    expect(wcag(4.499).normalAA).toBe(false);
    expect(wcag(4.5)).toMatchObject({ normalAA: true, largeAAA: true, normalAAA: false });
    expect(formatRatio(4.499)).toBe('4.49:1');
  });
});
