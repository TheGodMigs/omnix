'use server';

import { revalidatePath } from 'next/cache';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { isToolSlug } from '@/modules/tools';

/**
 * Records that the signed-in user used a tool. Stores only the tool slug — never file
 * names, sizes or content. Silently does nothing for visitors.
 */
export async function recordToolUse(slug: unknown): Promise<void> {
  if (!isToolSlug(slug)) return;
  const user = await getCurrentUser();
  if (!user) return;
  const limited = await rateLimit([{ rule: RULES.activityByUser, key: user.id }]);
  if (!limited.ok) return;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from('activity_events')
    .insert({ kind: 'tool.used', subject_type: 'tool', subject_id: slug });
  if (error) throw new Error('Could not record activity');
}

export type ClearState = { status: 'idle' | 'done' | 'error'; message?: string };

/** Deletes all of the signed-in user's activity (RLS restricts the delete to their rows). */
export async function clearActivity(): Promise<ClearState> {
  const user = await getCurrentUser();
  if (!user) return { status: 'error', message: 'Your session has ended. Sign in again.' };
  const limited = await rateLimit([{ rule: RULES.activityClearByUser, key: user.id }]);
  if (!limited.ok)
    return { status: 'error', message: 'Too many requests. Try again in a few minutes.' };
  const supabase = await createSupabaseServerClient();
  // PostgREST needs a filter on deletes; every id matches. RLS limits it to the owner.
  const { error } = await supabase.from('activity_events').delete().gte('id', 0);
  if (error) return { status: 'error', message: 'Your history couldn’t be cleared. Try again.' };
  revalidatePath('/app/activity');
  revalidatePath('/app');
  return { status: 'done', message: 'Your activity history has been cleared.' };
}
