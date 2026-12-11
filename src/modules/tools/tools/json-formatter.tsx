'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { SelectField } from '@/components/ui/select-field';
import { TextareaField } from '@/components/ui/textarea-field';
import { downloadBlob } from '@/lib/download';
import { formatJson, type JsonResult } from '../engines/json';
import { useToolRuntime } from '../runtime';
import { CopyButton } from '../ui/copy-button';

export default function JsonFormatterTool() {
  const { reportUse } = useToolRuntime();
  const [input, setInput] = useState('');
  const [indent, setIndent] = useState<'2' | '4' | 'tab'>('2');
  const [result, setResult] = useState<JsonResult | null>(null);

  const run = (mode: 'pretty' | 'minify') => {
    const next = formatJson(input, mode, indent === 'tab' ? 'tab' : (Number(indent) as 2 | 4));
    setResult(next);
    if (next.ok) reportUse();
  };

  const error = result && !result.ok ? result : null;
  const output = result?.ok ? result.output : '';

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <TextareaField
          label="JSON input"
          value={input}
          spellCheck={false}
          onChange={(e) => {
            setInput(e.target.value);
            setResult(null);
          }}
          placeholder='{"name": "OMNIX"}'
          error={
            error
              ? `${error.message}${error.line ? ` (line ${error.line}, column ${error.column})` : ''}`
              : undefined
          }
          className="[&_textarea]:min-h-80"
        />
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label="Indent"
            value={indent}
            onChange={(e) => setIndent(e.target.value as typeof indent)}
            options={[
              { value: '2', label: '2 spaces' },
              { value: '4', label: '4 spaces' },
              { value: 'tab', label: 'Tabs' },
            ]}
          />
          <Button onClick={() => run('pretty')} disabled={!input.trim()}>
            Format
          </Button>
          <Button variant="secondary" onClick={() => run('minify')} disabled={!input.trim()}>
            Minify
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="json-output" className="text-sm font-medium">
            Result
          </label>
          <textarea
            id="json-output"
            readOnly
            value={output}
            spellCheck={false}
            placeholder={
              result?.ok === false
                ? 'Fix the error to see the result.'
                : 'Formatted JSON appears here.'
            }
            className="min-h-80 rounded-md border border-line-strong bg-raised px-3 py-2 font-mono text-sm text-fg placeholder:text-fg-faint"
          />
        </div>
        {result?.ok ? (
          <p role="status" className="text-sm text-success">
            Valid JSON.
          </p>
        ) : null}
        <div className="flex gap-2">
          <CopyButton value={output} />
          <Button
            variant="secondary"
            size="sm"
            disabled={!output}
            onClick={() =>
              downloadBlob(new Blob([output], { type: 'application/json' }), 'formatted.json')
            }
          >
            Download
          </Button>
        </div>
      </div>
    </div>
  );
}
