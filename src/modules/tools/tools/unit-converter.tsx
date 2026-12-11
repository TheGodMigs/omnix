'use client';

import { ArrowLeftRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextField } from '@/components/ui/text-field';
import {
  UNIT_CATEGORIES,
  UnitError,
  convertUnit,
  formatNumber,
  type UnitCategory,
} from '../engines/units';
import { useToolRuntime } from '../runtime';

const DEFAULTS: Record<UnitCategory, [string, string]> = {
  length: ['km', 'mi'],
  mass: ['kg', 'lb'],
  data: ['GB', 'GiB'],
  time: ['h', 'min'],
  temperature: ['C', 'F'],
};

export default function UnitConverterTool() {
  const { reportUse } = useToolRuntime();
  const [category, setCategory] = useState<UnitCategory>('length');
  const [[from, to], setUnits] = useState<[string, string]>(DEFAULTS.length);
  const [value, setValue] = useState('1');
  const units = Object.entries(UNIT_CATEGORIES[category].units).map(([id, u]) => ({
    value: id,
    label: `${u.label} (${id})`,
  }));

  let result: string | null = null;
  let error: string | undefined;
  const trimmed = value.trim().replace(/,/g, '');
  if (trimmed) {
    const n = Number(trimmed);
    try {
      if (!/^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(trimmed)) throw new UnitError('Enter a number.');
      result = formatNumber(convertUnit(n, category, from, to));
    } catch (e) {
      error = e instanceof UnitError ? e.message : 'Enter a number.';
    }
  }

  useEffect(() => {
    if (result && value !== '1') reportUse();
  }, [result, value, reportUse]);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <SelectField
        label="Measure"
        value={category}
        onChange={(e) => {
          const next = e.target.value as UnitCategory;
          setCategory(next);
          setUnits(DEFAULTS[next]);
        }}
        options={Object.entries(UNIT_CATEGORIES).map(([id, c]) => ({ value: id, label: c.label }))}
        className="sm:w-64"
      />
      <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
        <div className="flex flex-col gap-3">
          <TextField
            label="Value"
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={error}
          />
          <SelectField
            label="From"
            value={from}
            onChange={(e) => setUnits([e.target.value, to])}
            options={units}
          />
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Swap units"
          onClick={() => setUnits([to, from])}
          className="justify-self-center sm:mb-1"
        >
          <ArrowLeftRight aria-hidden="true" strokeWidth={1.5} className="size-4" />
        </Button>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium" id="unit-result-label">
              Result
            </span>
            <output
              aria-labelledby="unit-result-label"
              aria-live="polite"
              className="flex h-10 items-center rounded-md border border-line bg-raised px-3 font-mono text-sm tabular-nums"
            >
              {result ?? '—'}
            </output>
          </div>
          <SelectField
            label="To"
            value={to}
            onChange={(e) => setUnits([from, e.target.value])}
            options={units}
          />
        </div>
      </div>
      <p className="text-xs text-fg-muted">
        Uses exact definitions (for example 1 inch = 2.54 cm, 1 lb = 0.45359237 kg). Results show up
        to 10 significant digits.
      </p>
    </div>
  );
}
