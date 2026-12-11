'use client';

import Link from 'next/link';
import type { Route } from 'next';
import { useTimeZone } from '@/lib/use-time-zone';
import { groupByDay, type ActivityItem } from './model';

export type ActivityListItem = Omit<ActivityItem, 'createdAt'> & { createdAt: string };

/** Activity grouped by day in the viewer's time zone. */
export function ActivityList({
  items,
  headingLevel = 2,
}: {
  items: ActivityListItem[];
  headingLevel?: 2 | 3;
}) {
  const timeZone = useTimeZone();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const time = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
  const groups = groupByDay(
    items.map((item) => ({ ...item, createdAt: new Date(item.createdAt) })),
    timeZone,
  );

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <section key={group.label} className="flex flex-col gap-2">
          <Heading className="label">{group.label}</Heading>
          <ol className="flex flex-col divide-y divide-line rounded-lg border border-line bg-surface">
            {group.items.map((item) => (
              <li key={item.id} className="flex items-center gap-4 px-4 py-2.5 text-sm">
                <time
                  dateTime={item.createdAt.toISOString()}
                  className="w-20 shrink-0 font-mono text-xs text-fg-muted tabular-nums"
                >
                  {time.format(item.createdAt)}
                </time>
                {item.href ? (
                  <Link
                    href={item.href as Route}
                    className="min-w-0 flex-1 truncate rounded-sm text-fg hover:text-accent"
                  >
                    {item.title}
                  </Link>
                ) : (
                  <span className="min-w-0 flex-1 truncate text-fg-muted">{item.title}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
