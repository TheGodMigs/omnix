'use client';

import { ArrowLeftRight, Check, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { contrastRatio, formatRatio, parseColor, toHex, wcag } from '../engines/contrast';
import { useToolRuntime } from '../runtime';

function ColorInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const parsed = parseColor(value);
  return (
    <div className="flex items-end gap-2">
      <TextField
        label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        error={parsed ? undefined : 'Use #rrggbb, #rgb or rgb(r, g, b).'}
        className="flex-1"
      />
      <input
        type="color"
        aria-label={`${label} picker`}
        value={parsed ? toHex(parsed) : '#000000'}
        onChange={(e) => onChange(e.target.value)}
        className="mb-0.5 h-10 w-12 cursor-pointer rounded-md border border-line-strong bg-surface p-1"
      />
    </div>
  );
}

/**
 * Colours are applied through the CSSOM rather than a style attribute: the CSP blocks
 * inline style attributes in server-rendered HTML.
 */
function Swatch({ fg, bg, children }: { fg: string; bg: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.style.setProperty('background-color', bg);
    ref.current?.style.setProperty('color', fg);
  }, [fg, bg]);
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="flex flex-col justify-center gap-3 rounded-lg border border-line p-8"
    >
      {children}
    </div>
  );
}

export default function ContrastCheckerTool() {
  const { reportUse } = useToolRuntime();
  const [fg, setFg] = useState('#1f2937');
  const [bg, setBg] = useState('#ffffff');
  const a = parseColor(fg);
  const b = parseColor(bg);
  const ratio = a && b ? contrastRatio(a, b) : null;
  const result = ratio ? wcag(ratio) : null;
  const touched = fg !== '#1f2937' || bg !== '#ffffff';

  useEffect(() => {
    if (touched && ratio) reportUse();
  }, [touched, ratio, reportUse]);

  const rows: Array<{ label: string; pass: boolean | undefined; need: string }> = [
    { label: 'Normal text · AA', pass: result?.normalAA, need: '4.5:1' },
    { label: 'Normal text · AAA', pass: result?.normalAAA, need: '7:1' },
    { label: 'Large text · AA', pass: result?.largeAA, need: '3:1' },
    { label: 'Large text · AAA', pass: result?.largeAAA, need: '4.5:1' },
    { label: 'UI components & graphics · AA', pass: result?.uiAA, need: '3:1' },
  ];

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <ColorInput label="Text colour" value={fg} onChange={setFg} />
        <ColorInput label="Background colour" value={bg} onChange={setBg} />
        <div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setFg(bg);
              setBg(fg);
            }}
          >
            <ArrowLeftRight aria-hidden="true" strokeWidth={1.5} className="size-4" /> Swap
          </Button>
        </div>
        <p className="font-mono text-4xl font-semibold tabular-nums" aria-live="polite">
          {ratio ? formatRatio(ratio) : '—'}
        </p>
        <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
          {rows.map((row) => (
            <li key={row.label} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              {row.pass === undefined ? null : row.pass ? (
                <Check aria-hidden="true" strokeWidth={1.5} className="size-4 text-success" />
              ) : (
                <X aria-hidden="true" strokeWidth={1.5} className="size-4 text-danger" />
              )}
              <span className="flex-1">{row.label}</span>
              <span className="font-mono text-xs text-fg-muted">needs {row.need}</span>
              <span className="w-12 text-right font-medium">
                {row.pass === undefined ? '—' : row.pass ? 'Pass' : 'Fail'}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-fg-muted">
          Large text is at least 24 px, or 18.66 px bold. Uses the WCAG 2.2 contrast formula.
        </p>
      </div>
      {a && b ? (
        <Swatch fg={toHex(a)} bg={toHex(b)}>
          <p className="text-3xl font-semibold">Large heading text</p>
          <p className="text-base">
            Body text at normal size. The quick brown fox jumps over the lazy dog.
          </p>
          <p className="text-sm">Small supporting text, 14 px.</p>
          <span className="mt-2 inline-flex h-10 w-fit items-center rounded-md border-2 border-current px-4 text-sm font-medium">
            Button outline
          </span>
        </Swatch>
      ) : null}
    </div>
  );
}
