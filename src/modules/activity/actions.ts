'use server';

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
