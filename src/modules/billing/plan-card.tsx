import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { describeLimits, formatPrice, type Plan } from './plans';

export function PlanCard({
  plan,
  highlighted = false,
  badge,
  children,
}: {
  plan: Plan;
  highlighted?: boolean;
  /** Replaces the default "Most room" badge. */
  badge?: string;
  /** Actions under the limits (e.g. an upgrade button). */
  children?: ReactNode;
}) {
  const headingId = `plan-${plan.id}`;
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'relative flex flex-col gap-6 rounded-lg border bg-surface p-6',
        highlighted ? 'border-accent' : 'border-line',
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 id={headingId} className="text-lg font-semibold">
            {plan.name}
          </h3>
          <p className="mt-1 text-sm text-fg-muted">{plan.tagline}</p>
        </div>
        {badge ? (
          <Badge tone="accent">{badge}</Badge>
        ) : highlighted ? (
          <Badge tone="accent">Most room</Badge>
        ) : null}
      </div>
      <p className="flex items-baseline gap-1">
        <span className="font-mono text-4xl font-medium tracking-tight tabular-nums">
          {formatPrice(plan)}
        </span>
        <span className="text-sm text-fg-muted">/ month</span>
      </p>
      <dl className="flex flex-col divide-y divide-line border-t border-line">
        {describeLimits(plan.limits).map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-sm">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="text-right font-mono text-fg tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {children ? <div className="mt-auto">{children}</div> : null}
    </section>
  );
}
