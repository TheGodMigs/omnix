'use client';

import { AlertTriangle } from 'lucide-react';
import { useTimeZone } from '@/lib/use-time-zone';
import type { SubscriptionSummary } from './subscription-summary';

/** One sentence about renewal, cancellation or a failed payment, with a local date. */
export function SubscriptionStatus({ summary }: { summary: NonNullable<SubscriptionSummary> }) {
  const timeZone = useTimeZone();
  const date = new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'long' }).format(
    new Date(summary.date),
  );
  const text = (
    <>
      {summary.lead} <time dateTime={summary.date}>{date}</time>
      {summary.after ? ` ${summary.after}` : '.'}
    </>
  );
  if (summary.tone === 'warning') {
    return (
      <p
        role="alert"
        className="flex items-start gap-2 rounded-md border border-warning/50 px-3 py-2.5 text-sm"
      >
        <AlertTriangle
          aria-hidden="true"
          strokeWidth={1.5}
          className="mt-0.5 size-4 shrink-0 text-warning"
        />
        <span>{text}</span>
      </p>
    );
  }
  return <p className="text-sm text-fg-muted">{text}</p>;
}
