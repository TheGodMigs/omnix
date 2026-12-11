'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function CopyButton({
  value,
  label = 'Copy',
  disabled,
  onCopied,
}: {
  value: string;
  label?: string;
  disabled?: boolean;
  onCopied?: () => void;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
      onCopied?.();
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 2000);
  };
  return (
    <>
      <Button variant="secondary" size="sm" onClick={copy} disabled={disabled || !value}>
        {state === 'copied' ? (
          <Check aria-hidden="true" strokeWidth={1.5} className="size-4 text-success" />
        ) : (
          <Copy aria-hidden="true" strokeWidth={1.5} className="size-4" />
        )}
        {state === 'copied' ? 'Copied' : label}
      </Button>
      <span role="status" className="sr-only">
        {state === 'copied'
          ? 'Copied to clipboard'
          : state === 'failed'
            ? 'Copy failed. Select the text and copy it manually.'
            : ''}
      </span>
    </>
  );
}
