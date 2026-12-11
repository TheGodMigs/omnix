import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

type Tone = 'neutral' | 'accent' | 'success' | 'warning';

const tones: Record<Tone, string> = {
  neutral: 'border-line-strong text-fg-muted',
  accent: 'border-accent/40 bg-accent-subtle text-fg',
  success: 'border-success/40 text-success',
  warning: 'border-warning/40 text-warning',
};

export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-xs tracking-wide whitespace-nowrap uppercase',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
