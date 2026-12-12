import type Stripe from 'stripe';
import { z } from 'zod';
import type { PlanId } from './plans';

/**
 * Stripe → OMNIX subscription sync. Pure logic with its I/O passed in, so it is unit-tested
 * with fakes and run in production by the webhook (src/app/api/stripe/webhook) and the
 * checkout return page with the real Stripe and Supabase clients.
 *
 * Ordering: events can arrive late, twice or out of order. The handler never trusts the
 * event payload's copy of the subscription: it re-fetches the subscription from Stripe and
 * stores that, so whatever order events arrive in, the stored row ends at Stripe's latest state.
 */

export const STRIPE_STATUSES = [
  'incomplete',
  'incomplete_expired',
  'trialing',
  'active',
  'past_due',
  'canceled',
  'unpaid',
  'paused',
] as const;
export type SubscriptionStatus = (typeof STRIPE_STATUSES)[number];

/** Stripe prices are found by lookup key, so ids can differ between sandbox and live. */
export function priceLookupKey(planId: Exclude<PlanId, 'free'>): string {
  return `omnix_${planId}_monthly`;
}

const PAID_PLAN = z.enum(['plus', 'pro']);

/** Which OMNIX plan a Stripe price sells, or null for a price that isn't ours. */
export function planIdForPrice(
  price: Pick<Stripe.Price, 'lookup_key' | 'metadata'>,
): PlanId | null {
  const fromKey = /^omnix_([a-z]+)_monthly$/.exec(price.lookup_key ?? '')?.[1];
  const parsed = PAID_PLAN.safeParse(fromKey ?? price.metadata?.omnix_plan);
  return parsed.success ? parsed.data : null;
}

export type SubscriptionRow = {
  id: string;
  user_id: string;
  plan_id: PlanId;
  stripe_price_id: string;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: boolean;
  cancel_at: string | null;
  canceled_at: string | null;
};

export class SubscriptionSyncError extends Error {
  override name = 'SubscriptionSyncError';
}

const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

/** Maps a Stripe subscription to its stored row. Throws if it doesn't sell an OMNIX plan. */
export function toSubscriptionRow(
  subscription: Stripe.Subscription,
  userId: string,
): SubscriptionRow {
  const item = subscription.items.data[0];
  if (!item || subscription.items.data.length !== 1) {
    throw new SubscriptionSyncError(`Subscription ${subscription.id} must have exactly one item`);
  }
  const planId = planIdForPrice(item.price);
  if (!planId) {
    throw new SubscriptionSyncError(
      `Subscription ${subscription.id} has a price that is not an OMNIX plan`,
    );
  }
  const status = z.enum(STRIPE_STATUSES).safeParse(subscription.status);
  if (!status.success) {
    throw new SubscriptionSyncError(`Subscription ${subscription.id} has an unknown status`);
  }
  const cancelAt = subscription.cancel_at ?? null;
  return {
    id: subscription.id,
    user_id: userId,
    plan_id: planId,
    stripe_price_id: item.price.id,
    status: status.data,
    current_period_start: iso(item.current_period_start),
    current_period_end: iso(item.current_period_end),
    cancel_at_period_end: subscription.cancel_at_period_end || cancelAt !== null,
    cancel_at: cancelAt === null ? null : iso(cancelAt),
    canceled_at: subscription.canceled_at === null ? null : iso(subscription.canceled_at),
  };
}

const idOf = (value: string | { id: string } | null | undefined) =>
  typeof value === 'string' ? value : (value?.id ?? null);

/** The subscription an event is about, or null for events OMNIX doesn't act on. */
export function subscriptionIdForEvent(event: Stripe.Event): string | null {
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
    case 'checkout.session.async_payment_failed':
      return event.data.object.mode === 'subscription'
        ? idOf(event.data.object.subscription)
        : null;
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
      return event.data.object.id;
    case 'invoice.paid':
    case 'invoice.payment_failed':
    case 'invoice.payment_action_required':
      return idOf(event.data.object.parent?.subscription_details?.subscription);
    default:
      return null;
  }
}

const userIdSchema = z.uuid();

export type SyncDeps = {
  retrieveSubscription(id: string): Promise<Stripe.Subscription>;
  /** The OMNIX user linked to a Stripe customer (billing_customers), if any. */
  userIdForCustomer(customerId: string): Promise<string | null>;
  upsertSubscription(row: SubscriptionRow): Promise<void>;
};

/**
 * Fetches a subscription's current state from Stripe and stores it.
 * The user comes from billing_customers (written when we created the customer), falling
 * back to the user_id metadata OMNIX sets on the subscription at checkout.
 */
export async function syncSubscription(
  deps: SyncDeps,
  subscriptionId: string,
): Promise<SubscriptionRow> {
  const subscription = await deps.retrieveSubscription(subscriptionId);
  const customerId = idOf(subscription.customer);
  const linked = customerId ? await deps.userIdForCustomer(customerId) : null;
  const userId = linked ?? userIdSchema.safeParse(subscription.metadata?.user_id).data ?? null;
  if (!userId) {
    throw new SubscriptionSyncError(
      `Subscription ${subscription.id} is not linked to an OMNIX user`,
    );
  }
  const row = toSubscriptionRow(subscription, userId);
  await deps.upsertSubscription(row);
  return row;
}

export type EventDeps = SyncDeps & {
  /** Records the event; returns false if it was already processed (a duplicate delivery). */
  claimEvent(id: string, type: string): Promise<boolean>;
  markEventProcessed(id: string): Promise<void>;
};

export type EventOutcome = 'synced' | 'ignored' | 'duplicate';

export async function handleStripeEvent(
  deps: EventDeps,
  event: Stripe.Event,
): Promise<EventOutcome> {
  const subscriptionId = subscriptionIdForEvent(event);
  if (!subscriptionId) return 'ignored';
  if (!(await deps.claimEvent(event.id, event.type))) return 'duplicate';
  await syncSubscription(deps, subscriptionId);
  await deps.markEventProcessed(event.id);
  return 'synced';
}
