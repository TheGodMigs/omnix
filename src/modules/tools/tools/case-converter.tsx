'use client';

import { useState } from 'react';
import { TextareaField } from '@/components/ui/textarea-field';
import { CASES, convertCase, type CaseName } from '../engines/text';
import { useToolRuntime } from '../runtime';
import { CopyButton } from '../ui/copy-button';

export default function CaseConverterTool() {
  const { reportUse } = useToolRuntime();
  const [text, setText] = useState('');

  return (
    <div className="flex flex-col gap-6">
      <TextareaField
        label="Your text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type or paste text here."
        className="[&_textarea]:min-h-32 [&_textarea]:font-sans"
      />
      <ul className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
        {(Object.keys(CASES) as CaseName[]).map((name) => {
          const value = text ? convertCase(text, name) : '';
          return (
            <li
              key={name}
              className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
            >
              <span className="label w-36 shrink-0">{CASES[name]}</span>
              <output
                aria-label={CASES[name]}
                className="min-w-0 flex-1 font-mono text-sm break-all text-fg"
              >
                {value || <span className="text-fg-faint">—</span>}
              </output>
              <CopyButton value={value} label="Copy" onCopied={reportUse} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
