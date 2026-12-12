import 'server-only';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getStripe, type Stripe } from '@/lib/stripe';
import type { Plan } from './plans';
import {
  priceLookupKey,
  syncSubscription,
  type EventDeps,
  type SubscriptionRow,
} from './subscription-sync';

/** Production wiring for subscription-sync: real Stripe, service-role Supabase. */
export function stripeSyncDeps(): EventDeps {
  const stripe = getStripe();
  const admin = createSupabaseAdminClient();
  return {
    retrieveSubscription: (id) => stripe.subscriptions.retrieve(id),
    async userIdForCustomer(customerId) {
      const { data, error } = await admin
        .from('billing_customers')
        .select('user_id')
        .eq('stripe_customer_id', customerId)
        .maybeSingle();
      if (error) throw new Error(`Could not look up the customer: ${error.message}`);
      return data ? String(data.user_id) : null;
    },
    async upsertSubscription(row: SubscriptionRow) {
      const { error } = await admin.from('subscriptions').upsert(row, { onConflict: 'id' });
      if (error) throw new Error(`Could not store the subscription: ${error.message}`);
    },
    async claimEvent(id, type) {
      const { error } = await admin
        .from('stripe_events')
        .upsert({ id, type }, { onConflict: 'id', ignoreDuplicates: true });
      if (error) throw new Error(`Could not record the event: ${error.message}`);
      const { data, error: readError } = await admin
        .from('stripe_events')
        .select('processed_at')
        .eq('id', id)
        .single();
      if (readError) throw new Error(`Could not read the event: ${readError.message}`);
      return data.processed_at === null;
    },
    async markEventProcessed(id) {
      const { error } = await admin
        .from('stripe_events')
        .update({ processed_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw new Error(`Could not mark the event processed: ${error.message}`);
    },
  };
}

/** The user's Stripe customer id, if they have one. */
export async function findCustomerId(userId: string): Promise<string | null> {
  const { data, error } = await createSupabaseAdminClient()
    .from('billing_customers')
    .select('stripe_customer_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up the customer: ${error.message}`);
  return data ? String(data.stripe_customer_id) : null;
}

/**
 * The user's Stripe customer, created on first checkout. The idempotency key makes two
 * simultaneous first checkouts share one customer; the unique user_id keeps one link.
 */
export async function getOrCreateCustomerId(user: { id: string; email?: string }): Promise<string> {
  const existing = await findCustomerId(user.id);
  if (existing) return existing;
  const customer = await getStripe().customers.create(
    { email: user.email, metadata: { user_id: user.id } },
    { idempotencyKey: `omnix-customer-${user.id}` },
  );
  const { error } = await createSupabaseAdminClient()
    .from('billing_customers')
    .upsert(
      { user_id: user.id, stripe_customer_id: customer.id },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
  if (error) throw new Error(`Could not link the customer: ${error.message}`);
  const linked = await findCustomerId(user.id);
  if (!linked) throw new Error('The customer link was not stored');
  return linked;
}

/**
 * The live Stripe price for a paid plan, checked against the plans table (rule 9): if the
 * amounts disagree, checkout refuses rather than charge a price the site doesn't show.
 */
export async function priceForPlan(plan: Plan): Promise<Stripe.Price> {
  if (plan.id === 'free') throw new Error('Free has no price');
  const { data } = await getStripe().prices.list({
    lookup_keys: [priceLookupKey(plan.id)],
    active: true,
    limit: 1,
  });
  const price = data[0];
  if (
    !price ||
    price.unit_amount !== plan.priceCents ||
    price.currency !== plan.currency ||
    price.recurring?.interval !== 'month'
  ) {
    throw new Error(`The Stripe price for ${plan.id} is missing or doesn't match the plans table`);
  }
  return price;
}

const sessionIdSchema = z.string().regex(/^cs_(test|live)_[A-Za-z0-9]+$/);

/**
 * On return from checkout, syncs the new subscription right away instead of waiting for
 * the webhook. Only for the session's own user; anything else is ignored.
 */
export async function confirmCheckoutSession(sessionId: unknown, userId: string): Promise<boolean> {
  const parsed = sessionIdSchema.safeParse(sessionId);
  if (!parsed.success) return false;
  const session = await getStripe().checkout.sessions.retrieve(parsed.data);
  if (session.client_reference_id !== userId || session.mode !== 'subscription') return false;
  const subscriptionId =
    typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  if (!subscriptionId) return false;
  await syncSubscription(stripeSyncDeps(), subscriptionId);
  return true;
}
