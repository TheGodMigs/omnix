'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient, getCurrentUser } from '@/lib/supabase/server';
import { isToolSlug } from '@/modules/tools';

export type FavoriteResult = { ok: true; favorite: boolean } | { ok: false; error: string };

const input = z.object({
  slug: z.string().refine(isToolSlug, 'Unknown tool'),
  favorite: z.boolean(),
});

export async function setToolFavorite(raw: {
  slug: string;
  favorite: boolean;
}): Promise<FavoriteResult> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return { ok: false, error: 'That tool doesn’t exist.' };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: 'Sign in to save favorites.' };

  const limited = await rateLimit([{ rule: RULES.favoritesByUser, key: user.id }]);
  if (!limited.ok) return { ok: false, error: 'Too many changes. Try again in a few minutes.' };

  const supabase = await createSupabaseServerClient();
  const { slug, favorite } = parsed.data;
  if (favorite) {
    const { error } = await supabase
      .from('favorites')
      .upsert(
        { item_type: 'tool', item_id: slug },
        { onConflict: 'user_id,item_type,item_id', ignoreDuplicates: true },
      );
    if (error) {
      if (error.hint === 'favorites_limit') {
        return {
          ok: false,
          error: 'You’ve reached the favorites limit on your plan. Remove one to add another.',
        };
      }
      return { ok: false, error: 'Couldn’t save the favorite. Try again.' };
    }
  } else {
    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('item_type', 'tool')
      .eq('item_id', slug);
    if (error) return { ok: false, error: 'Couldn’t remove the favorite. Try again.' };
  }
  revalidatePath('/app/tools');
  revalidatePath('/app');
  return { ok: true, favorite };
}
