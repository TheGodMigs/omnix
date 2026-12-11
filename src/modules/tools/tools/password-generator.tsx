'use client';

import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckboxField } from '@/components/ui/checkbox-field';
import {
  CHARSETS,
  generatePassword,
  passwordEntropy,
  strengthLabel,
  type CharsetName,
  type PasswordOptions,
} from '../engines/password';
import { useToolRuntime } from '../runtime';
import { CopyButton } from '../ui/copy-button';

const SET_LABELS: Record<CharsetName, string> = {
  lower: 'Lowercase (a–z)',
  upper: 'Uppercase (A–Z)',
  digits: 'Numbers (0–9)',
  symbols: `Symbols (${CHARSETS.symbols})`,
};

export default function PasswordGeneratorTool() {
  const { reportUse } = useToolRuntime();
  const [options, setOptions] = useState<PasswordOptions>({
    length: 20,
    sets: ['lower', 'upper', 'digits', 'symbols'],
    avoidAmbiguous: false,
  });
  // Rendered on the client only (see tool-component.tsx), so this runs in the browser.
  const [password, setPassword] = useState(() => generatePassword(options));

  const generate = (next: PasswordOptions) =>
    next.sets.length === 0 ? '' : generatePassword(next);
  const update = (patch: Partial<PasswordOptions>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    setPassword(generate(next));
  };
  const regenerate = () => setPassword(generate(options));

  const toggle = (name: CharsetName, on: boolean) =>
    update({ sets: on ? [...options.sets, name] : options.sets.filter((s) => s !== name) });

  const bits = passwordEntropy(options);

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
        <output
          aria-label="Generated password"
          className="block font-mono text-lg break-all text-fg"
        >
          {password || 'Choose at least one character type.'}
        </output>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={regenerate}
            disabled={options.sets.length === 0}
          >
            <RefreshCw aria-hidden="true" strokeWidth={1.5} className="size-4" /> New password
          </Button>
          <CopyButton value={password} onCopied={reportUse} />
          {password ? (
            <span className="ml-auto font-mono text-xs text-fg-muted tabular-nums">
              {strengthLabel(bits)} · {Math.round(bits)} bits
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password-length" className="text-sm font-medium">
          Length <span className="font-mono text-fg-muted tabular-nums">{options.length}</span>
        </label>
        <input
          id="password-length"
          type="range"
          min={8}
          max={64}
          value={options.length}
          onChange={(e) => update({ length: Number(e.target.value) })}
          className="accent-(--accent)"
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Include</legend>
        {(Object.keys(SET_LABELS) as CharsetName[]).map((name) => (
          <CheckboxField
            key={name}
            label={SET_LABELS[name]}
            checked={options.sets.includes(name)}
            onChange={(e) => toggle(name, e.target.checked)}
          />
        ))}
        <CheckboxField
          label="Avoid look-alike characters (l, I, 1, O, 0, o)"
          checked={options.avoidAmbiguous}
          onChange={(e) => update({ avoidAmbiguous: e.target.checked })}
          className="mt-2"
        />
      </fieldset>
      <p className="text-xs text-fg-muted">
        Generated with your browser’s cryptographically secure random number generator. Passwords
        are never stored or sent.
      </p>
    </div>
  );
}
