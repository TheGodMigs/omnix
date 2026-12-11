import 'server-only';
import { z } from 'zod';
import { createSupabasePublicClient } from '@/lib/supabase/public';
import { planRowSchema, type Plan } from './plans';

/** Active plans in display order, validated. Throws if the catalogue is unreadable or malformed. */
export async function getPublicPlans(): Promise<Plan[]> {
  const { data, error } = await createSupabasePublicClient()
    .from('plans')
    .select('id, name, tagline, price_cents, currency, limits')
    .eq('is_active', true)
    .order('sort_order');
  if (error) throw new Error(`Could not load plans: ${error.message}`);
  return z.array(planRowSchema).parse(data);
}
