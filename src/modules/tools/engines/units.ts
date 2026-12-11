type LinearUnit = { label: string; factor: number };

/** Factors convert to the category's base unit (exact definitions where they exist). */
export const UNIT_CATEGORIES = {
  length: {
    label: 'Length',
    units: {
      mm: { label: 'Millimetres', factor: 0.001 },
      cm: { label: 'Centimetres', factor: 0.01 },
      m: { label: 'Metres', factor: 1 },
      km: { label: 'Kilometres', factor: 1000 },
      in: { label: 'Inches', factor: 0.0254 },
      ft: { label: 'Feet', factor: 0.3048 },
      yd: { label: 'Yards', factor: 0.9144 },
      mi: { label: 'Miles', factor: 1609.344 },
      nmi: { label: 'Nautical miles', factor: 1852 },
    },
  },
  mass: {
    label: 'Weight',
    units: {
      mg: { label: 'Milligrams', factor: 0.000001 },
      g: { label: 'Grams', factor: 0.001 },
      kg: { label: 'Kilograms', factor: 1 },
      t: { label: 'Tonnes', factor: 1000 },
      oz: { label: 'Ounces', factor: 0.028349523125 },
      lb: { label: 'Pounds', factor: 0.45359237 },
      st: { label: 'Stone', factor: 6.35029318 },
    },
  },
  data: {
    label: 'Data size',
    units: {
      B: { label: 'Bytes', factor: 1 },
      kB: { label: 'Kilobytes (1000)', factor: 1e3 },
      MB: { label: 'Megabytes (1000²)', factor: 1e6 },
      GB: { label: 'Gigabytes (1000³)', factor: 1e9 },
      TB: { label: 'Terabytes (1000⁴)', factor: 1e12 },
      KiB: { label: 'Kibibytes (1024)', factor: 1024 },
      MiB: { label: 'Mebibytes (1024²)', factor: 1024 ** 2 },
      GiB: { label: 'Gibibytes (1024³)', factor: 1024 ** 3 },
      TiB: { label: 'Tebibytes (1024⁴)', factor: 1024 ** 4 },
    },
  },
  time: {
    label: 'Time',
    units: {
      ms: { label: 'Milliseconds', factor: 0.001 },
      s: { label: 'Seconds', factor: 1 },
      min: { label: 'Minutes', factor: 60 },
      h: { label: 'Hours', factor: 3600 },
      d: { label: 'Days', factor: 86400 },
      wk: { label: 'Weeks', factor: 604800 },
    },
  },
  temperature: {
    label: 'Temperature',
    units: {
      C: { label: 'Celsius', factor: 1 },
      F: { label: 'Fahrenheit', factor: 1 },
      K: { label: 'Kelvin', factor: 1 },
    },
  },
} as const satisfies Record<string, { label: string; units: Record<string, LinearUnit> }>;

export type UnitCategory = keyof typeof UNIT_CATEGORIES;

function toCelsius(value: number, unit: string): number {
  if (unit === 'F') return ((value - 32) * 5) / 9;
  if (unit === 'K') return value - 273.15;
  return value;
}

function fromCelsius(value: number, unit: string): number {
  if (unit === 'F') return (value * 9) / 5 + 32;
  if (unit === 'K') return value + 273.15;
  return value;
}

export class UnitError extends Error {}

export function convertUnit(
  value: number,
  category: UnitCategory,
  from: string,
  to: string,
): number {
  if (!Number.isFinite(value)) throw new UnitError('Enter a number.');
  const units: Record<string, LinearUnit> = UNIT_CATEGORIES[category].units;
  const a = units[from];
  const b = units[to];
  if (!a || !b) throw new UnitError('Unknown unit.');
  if (category === 'temperature') {
    const celsius = toCelsius(value, from);
    if (celsius < -273.15) throw new UnitError('That is colder than absolute zero.');
    return fromCelsius(celsius, to);
  }
  if (value < 0) throw new UnitError('Enter a value of zero or more.');
  return (value * a.factor) / b.factor;
}

/** Up to 10 significant digits, trailing zeros removed, scientific notation for extremes. */
export function formatNumber(value: number): string {
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e15 || abs < 1e-6) return value.toExponential(6).replace(/\.?0+e/, 'e');
  return Number(value.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 10 });
}
