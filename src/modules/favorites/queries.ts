import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/** Slugs of the signed-in user's starred tools, newest first. RLS scopes rows to the user. */
export async function getFavoriteToolSlugs(): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('favorites')
    .select('item_id')
    .eq('item_type', 'tool')
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load favorites');
  return data.map((row) => row.item_id as string);
}
