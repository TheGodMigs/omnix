import { convertUnit, formatNumber, UnitError } from './units';

describe('convertUnit', () => {
  it('converts with exact definitions', () => {
    expect(convertUnit(1, 'length', 'in', 'cm')).toBeCloseTo(2.54, 12);
    expect(convertUnit(1, 'length', 'mi', 'km')).toBeCloseTo(1.609344, 12);
    expect(convertUnit(1, 'mass', 'lb', 'kg')).toBeCloseTo(0.45359237, 12);
    expect(convertUnit(1, 'data', 'GiB', 'MB')).toBeCloseTo(1073.741824, 9);
    expect(convertUnit(90, 'time', 'min', 'h')).toBe(1.5);
  });

  it('converts temperatures', () => {
    expect(convertUnit(100, 'temperature', 'C', 'F')).toBeCloseTo(212, 10);
    expect(convertUnit(-40, 'temperature', 'F', 'C')).toBeCloseTo(-40, 10);
    expect(convertUnit(0, 'temperature', 'K', 'C')).toBeCloseTo(-273.15, 10);
    expect(() => convertUnit(-500, 'temperature', 'C', 'K')).toThrow(UnitError);
  });

  it('rejects negative sizes and unknown units', () => {
    expect(() => convertUnit(-1, 'length', 'm', 'km')).toThrow(UnitError);
    expect(() => convertUnit(1, 'length', 'm', 'parsec')).toThrow('Unknown unit');
  });

  it('formats results', () => {
    expect(formatNumber(1234567.891)).toBe('1,234,567.891');
    expect(formatNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatNumber(1e20)).toBe('1e+20');
    expect(formatNumber(0)).toBe('0');
  });
});
