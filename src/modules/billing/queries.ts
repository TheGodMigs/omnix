import 'server-only';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { PLAN_IDS } from './plans';
import { STRIPE_STATUSES } from './subscription-sync';

const subscriptionSchema = z.object({
  id: z.string(),
  plan_id: z.enum(PLAN_IDS),
  status: z.enum(STRIPE_STATUSES),
  current_period_start: z.string(),
  current_period_end: z.string(),
  cancel_at_period_end: z.boolean(),
  cancel_at: z.string().nullable(),
});

export type BillingSubscription = z.infer<typeof subscriptionSchema>;

export type BillingOverview = {
  /** The subscription to show: the one granting the plan, else the most recent. */
  subscription: BillingSubscription | null;
  hasCustomer: boolean;
};

const ORDER: Record<BillingSubscription['status'], number> = {
  active: 0,
  trialing: 0,
  past_due: 1,
  unpaid: 2,
  paused: 2,
  incomplete: 3,
  canceled: 4,
  incomplete_expired: 5,
};

/** The signed-in user's own billing state (RLS: own rows only). */
export async function getBillingOverview(): Promise<BillingOverview> {
  const supabase = await createSupabaseServerClient();
  const [subscriptions, customer] = await Promise.all([
    supabase
      .from('subscriptions')
      .select(
        'id, plan_id, status, current_period_start, current_period_end, cancel_at_period_end, cancel_at',
      )
      .order('updated_at', { ascending: false })
      .limit(20),
    supabase.from('billing_customers').select('user_id').maybeSingle(),
  ]);
  if (subscriptions.error)
    throw new Error(`Could not load billing: ${subscriptions.error.message}`);
  if (customer.error) throw new Error(`Could not load billing: ${customer.error.message}`);
  const rows = z.array(subscriptionSchema).parse(subscriptions.data);
  const sorted = [...rows].sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  return { subscription: sorted[0] ?? null, hasCustomer: customer.data !== null };
}
