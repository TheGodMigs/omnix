// @vitest-environment node
import type Stripe from 'stripe';
import { describe, expect, it } from 'vitest';
import {
  SubscriptionSyncError,
  handleStripeEvent,
  planIdForPrice,
  subscriptionIdForEvent,
  toSubscriptionRow,
  type EventDeps,
  type SubscriptionRow,
} from './subscription-sync';

const USER = '11111111-1111-4111-8111-111111111111';
const T0 = 1_800_000_000; // seconds

function subscription(overrides: {
  id?: string;
  status?: string;
  lookupKey?: string | null;
  planMeta?: string;
  cancelAt?: number | null;
  cancelAtPeriodEnd?: boolean;
  customer?: string;
  metadata?: Record<string, string>;
  start?: number;
}): Stripe.Subscription {
  const start = overrides.start ?? T0;
  return {
    id: overrides.id ?? 'sub_1',
    object: 'subscription',
    status: overrides.status ?? 'active',
    customer: overrides.customer ?? 'cus_1',
    cancel_at: overrides.cancelAt ?? null,
    cancel_at_period_end: overrides.cancelAtPeriodEnd ?? false,
    canceled_at: null,
    metadata: overrides.metadata ?? {},
    items: {
      object: 'list',
      data: [
        {
          id: 'si_1',
          current_period_start: start,
          current_period_end: start + 30 * 86_400,
          price: {
            id: 'price_1',
            lookup_key:
              overrides.lookupKey === undefined ? 'omnix_plus_monthly' : overrides.lookupKey,
            metadata: overrides.planMeta ? { omnix_plan: overrides.planMeta } : {},
          },
        },
      ],
    },
  } as unknown as Stripe.Subscription;
}

function event(type: string, object: Record<string, unknown>, id = `evt_${type}`): Stripe.Event {
  return { id, type, data: { object } } as unknown as Stripe.Event;
}

/** In-memory Stripe + database, as the webhook sees them. */
function fakeWorld(initial: Stripe.Subscription) {
  const state = {
    stripe: initial,
    rows: new Map<string, SubscriptionRow>(),
    events: new Map<string, boolean>(),
  };
  const deps: EventDeps = {
    retrieveSubscription: async () => state.stripe,
    userIdForCustomer: async (customer) => (customer === 'cus_1' ? USER : null),
    upsertSubscription: async (row) => void state.rows.set(row.id, row),
    claimEvent: async (id) => {
      if (state.events.get(id)) return false;
      state.events.set(id, false);
      return true;
    },
    markEventProcessed: async (id) => void state.events.set(id, true),
  };
  return { state, deps };
}

describe('planIdForPrice', () => {
  it('maps OMNIX lookup keys and metadata to plans', () => {
    expect(planIdForPrice({ lookup_key: 'omnix_plus_monthly', metadata: {} })).toBe('plus');
    expect(planIdForPrice({ lookup_key: 'omnix_pro_monthly', metadata: {} })).toBe('pro');
    expect(planIdForPrice({ lookup_key: null, metadata: { omnix_plan: 'pro' } })).toBe('pro');
  });

  it('rejects prices that are not OMNIX paid plans', () => {
    expect(planIdForPrice({ lookup_key: 'omnix_free_monthly', metadata: {} })).toBeNull();
    expect(planIdForPrice({ lookup_key: 'other_product', metadata: {} })).toBeNull();
    expect(planIdForPrice({ lookup_key: null, metadata: {} })).toBeNull();
  });
});

describe('toSubscriptionRow', () => {
  it('maps the subscription, using the item billing period', () => {
    const row = toSubscriptionRow(subscription({}), USER);
    expect(row).toMatchObject({
      id: 'sub_1',
      user_id: USER,
      plan_id: 'plus',
      stripe_price_id: 'price_1',
      status: 'active',
      current_period_start: new Date(T0 * 1000).toISOString(),
      cancel_at_period_end: false,
      cancel_at: null,
    });
  });

  it('treats a scheduled cancel date as cancelling', () => {
    const row = toSubscriptionRow(subscription({ cancelAt: T0 + 100 }), USER);
    expect(row.cancel_at_period_end).toBe(true);
    expect(row.cancel_at).toBe(new Date((T0 + 100) * 1000).toISOString());
  });

  it('refuses subscriptions for other products or unknown statuses', () => {
    expect(() => toSubscriptionRow(subscription({ lookupKey: 'x' }), USER)).toThrow(
      SubscriptionSyncError,
    );
    expect(() => toSubscriptionRow(subscription({ status: 'mystery' }), USER)).toThrow(
      SubscriptionSyncError,
    );
  });
});

describe('subscriptionIdForEvent', () => {
  it('finds the subscription in each handled event type', () => {
    expect(
      subscriptionIdForEvent(
        event('checkout.session.completed', { mode: 'subscription', subscription: 'sub_9' }),
      ),
    ).toBe('sub_9');
    expect(subscriptionIdForEvent(event('customer.subscription.updated', { id: 'sub_8' }))).toBe(
      'sub_8',
    );
    expect(subscriptionIdForEvent(event('customer.subscription.deleted', { id: 'sub_7' }))).toBe(
      'sub_7',
    );
    expect(
      subscriptionIdForEvent(
        event('invoice.payment_failed', {
          parent: { subscription_details: { subscription: 'sub_6' } },
        }),
      ),
    ).toBe('sub_6');
    expect(
      subscriptionIdForEvent(
        event('invoice.paid', {
          parent: { subscription_details: { subscription: { id: 'sub_5' } } },
        }),
      ),
    ).toBe('sub_5');
  });

  it('ignores events OMNIX does not act on', () => {
    expect(
      subscriptionIdForEvent(
        event('checkout.session.completed', { mode: 'payment', subscription: null }),
      ),
    ).toBeNull();
    expect(subscriptionIdForEvent(event('invoice.paid', { parent: null }))).toBeNull();
    expect(subscriptionIdForEvent(event('customer.created', { id: 'cus_1' }))).toBeNull();
  });
});

describe('handleStripeEvent', () => {
  it('stores the subscription Stripe has now, not the copy in the event', async () => {
    const { state, deps } = fakeWorld(subscription({ lookupKey: 'omnix_pro_monthly' }));
    // A stale "updated" event still carrying Plus arrives after the upgrade to Pro.
    const stale = event('customer.subscription.updated', { id: 'sub_1', items: 'plus (stale)' });
    expect(await handleStripeEvent(deps, stale)).toBe('synced');
    expect(state.rows.get('sub_1')?.plan_id).toBe('pro');
  });

  it('ends at the latest state whatever order events arrive in', async () => {
    const { state, deps } = fakeWorld(subscription({ status: 'canceled' }));
    const created = event('customer.subscription.created', { id: 'sub_1' }, 'evt_a');
    const deleted = event('customer.subscription.deleted', { id: 'sub_1' }, 'evt_b');
    await handleStripeEvent(deps, deleted);
    await handleStripeEvent(deps, created); // arrives last, but describes an older state
    expect(state.rows.get('sub_1')?.status).toBe('canceled');
  });

  it('skips duplicate deliveries of an event already processed', async () => {
    const { state, deps } = fakeWorld(subscription({}));
    const paid = event('invoice.paid', {
      parent: { subscription_details: { subscription: 'sub_1' } },
    });
    expect(await handleStripeEvent(deps, paid)).toBe('synced');
    state.rows.clear();
    expect(await handleStripeEvent(deps, paid)).toBe('duplicate');
    expect(state.rows.size).toBe(0);
  });

  it('retries an event whose earlier attempt failed', async () => {
    const { state, deps } = fakeWorld(subscription({}));
    const failing = {
      ...deps,
      upsertSubscription: async () => Promise.reject(new Error('db down')),
    };
    const updated = event('customer.subscription.updated', { id: 'sub_1' });
    await expect(handleStripeEvent(failing, updated)).rejects.toThrow('db down');
    expect(await handleStripeEvent(deps, updated)).toBe('synced');
    expect(state.rows.get('sub_1')?.plan_id).toBe('plus');
  });

  it('records past_due after a failed renewal payment', async () => {
    const { state, deps } = fakeWorld(subscription({ status: 'past_due' }));
    await handleStripeEvent(
      deps,
      event('invoice.payment_failed', {
        parent: { subscription_details: { subscription: 'sub_1' } },
      }),
    );
    expect(state.rows.get('sub_1')?.status).toBe('past_due');
  });

  it('links by subscription metadata when the customer link is missing', async () => {
    const { state, deps } = fakeWorld(
      subscription({ customer: 'cus_other', metadata: { user_id: USER } }),
    );
    await handleStripeEvent(deps, event('customer.subscription.created', { id: 'sub_1' }));
    expect(state.rows.get('sub_1')?.user_id).toBe(USER);
  });

  it('refuses a subscription that belongs to no OMNIX user', async () => {
    const { deps } = fakeWorld(
      subscription({ customer: 'cus_other', metadata: { user_id: 'not-a-uuid' } }),
    );
    await expect(
      handleStripeEvent(deps, event('customer.subscription.created', { id: 'sub_1' })),
    ).rejects.toThrow(SubscriptionSyncError);
  });

  it('ignores unrelated events without recording them', async () => {
    const { state, deps } = fakeWorld(subscription({}));
    expect(await handleStripeEvent(deps, event('customer.created', { id: 'cus_1' }))).toBe(
      'ignored',
    );
    expect(state.events.size).toBe(0);
  });
});
