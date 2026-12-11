import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A labelled value set in mono with tabular figures — usage, prices, counts. */
export function Readout({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <dt className="label">{label}</dt>
      <dd className="font-mono text-sm text-fg tabular-nums">{value}</dd>
    </div>
  );
}
