import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { projectTitles } from '@/modules/projects/server';
import {
  ACTIVITY_RANGES,
  activityRowSchema,
  describeActivity,
  type ActivityFilter,
  type ActivityItem,
} from './model';

export const ACTIVITY_PAGE_SIZE = 50;

/**
 * The signed-in user's activity, newest first. RLS limits rows to the owner and to the
 * plan's retention window; `before` is an id cursor for "show older".
 */
export async function listActivity(
  filter: ActivityFilter,
  limit = ACTIVITY_PAGE_SIZE,
): Promise<{ items: ActivityItem[]; nextBefore: number | null }> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('activity_events')
    .select('id, kind, subject_type, subject_id, created_at')
    .order('id', { ascending: false })
    .limit(limit + 1);
  if (filter.tool) query = query.eq('subject_type', 'tool').eq('subject_id', filter.tool);
  const days = ACTIVITY_RANGES[filter.range];
  if (days !== null)
    query = query.gte('created_at', new Date(Date.now() - days * 86_400_000).toISOString());
  if (filter.before) query = query.lt('id', filter.before);

  const { data, error } = await query;
  if (error) throw new Error('Could not load activity');
  const rows = activityRowSchema.array().parse(data);
  const page = rows.slice(0, limit);
  const projectIds = [
    ...new Set(
      page.flatMap((row) =>
        row.subject_type === 'project' && row.subject_id ? [row.subject_id] : [],
      ),
    ),
  ];
  const titles = await projectTitles(projectIds);
  return {
    items: page.map((row) => describeActivity(row, titles)),
    nextBefore: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
  };
}

/** Tool slugs that appear in the user's visible history (for the filter menu). */
export async function usedToolSlugs(): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('activity_events')
    .select('subject_id')
    .eq('subject_type', 'tool')
    .order('id', { ascending: false })
    .limit(1000);
  if (error) throw new Error('Could not load activity');
  return [
    ...new Set(data.map((row) => row.subject_id).filter((v): v is string => typeof v === 'string')),
  ];
}
