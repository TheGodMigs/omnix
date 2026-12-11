'use client';

import { useId, useLayoutEffect, useRef } from 'react';
import { cn } from '@/lib/cn';

/**
 * Labelled usage bar ("12 of 20"). The fill width is set through the CSSOM: the CSP
 * blocks inline style attributes in server-rendered HTML.
 */
export function UsageMeter({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number | null;
}) {
  const id = useId();
  const fill = useRef<HTMLDivElement>(null);
  const ratio = limit ? Math.min(1, used / limit) : 0;

  useLayoutEffect(() => {
    fill.current?.style.setProperty('width', `${ratio * 100}%`);
  }, [ratio]);

  const value =
    limit === null
      ? `${used.toLocaleString('en-US')} · unlimited`
      : `${used.toLocaleString('en-US')} of ${limit.toLocaleString('en-US')}`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <span id={id} className="label">
          {label}
        </span>
        <span className="font-mono text-sm tabular-nums">{value}</span>
      </div>
      {limit === null ? null : (
        <div
          role="meter"
          aria-labelledby={id}
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={Math.min(used, limit)}
          aria-valuetext={value}
          className="h-1.5 overflow-hidden rounded-full bg-raised"
        >
          <div
            ref={fill}
            className={cn('h-full w-0 rounded-full', ratio >= 1 ? 'bg-warning' : 'bg-accent')}
          />
        </div>
      )}
    </div>
  );
}
