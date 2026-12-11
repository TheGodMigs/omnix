import { z } from 'zod';
import { getTool } from '@/modules/tools';

export const ACTIVITY_RANGES = { '7d': 7, '30d': 30, all: null } as const;
export type ActivityRange = keyof typeof ACTIVITY_RANGES;

/** Filters from the URL. Anything unexpected falls back to the default. */
export const activityFilterSchema = z.object({
  tool: z
    .string()
    .optional()
    .transform((v) => (v && getTool(v) ? v : undefined))
    .catch(undefined),
  range: z.enum(['7d', '30d', 'all']).catch('all').default('all'),
  before: z.coerce.number().int().positive().optional().catch(undefined),
});

export type ActivityFilter = z.output<typeof activityFilterSchema>;

/** Row as stored; validated when read (rule 5). */
export const activityRowSchema = z.object({
  id: z.number().int(),
  kind: z.string(),
  subject_type: z.string().nullable(),
  subject_id: z.string().nullable(),
  created_at: z.string(),
});

export type ActivityItem = { id: number; title: string; href: string | null; createdAt: Date };

export function describeActivity(row: z.output<typeof activityRowSchema>): ActivityItem {
  const createdAt = new Date(row.created_at);
  if (row.kind === 'tool.used' && row.subject_type === 'tool' && row.subject_id) {
    const tool = getTool(row.subject_id);
    return tool
      ? { id: row.id, title: `Used ${tool.name}`, href: `/app/tools/${tool.slug}`, createdAt }
      : { id: row.id, title: 'Used a tool that is no longer available', href: null, createdAt };
  }
  return { id: row.id, title: 'Activity', href: null, createdAt };
}

/** Groups items (already newest first) by calendar day in the given time zone. */
export function groupByDay(
  items: ActivityItem[],
  timeZone: string,
  now = new Date(),
): Array<{ label: string; items: ActivityItem[] }> {
  const key = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
  const today = key(now);
  const yesterday = key(new Date(now.getTime() - 86_400_000));
  const long = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const groups: Array<{ day: string; label: string; items: ActivityItem[] }> = [];
  for (const item of items) {
    const day = key(item.createdAt);
    let group = groups.at(-1);
    if (!group || group.day !== day) {
      group = {
        day,
        label:
          day === today ? 'Today' : day === yesterday ? 'Yesterday' : long.format(item.createdAt),
        items: [],
      };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups.map(({ label, items: list }) => ({ label, items: list }));
}
