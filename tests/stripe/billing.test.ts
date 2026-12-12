/**
 * Billing against a real Stripe sandbox (test mode) and the local Supabase stack:
 * real subscriptions are created and changed through Stripe's API, and the events Stripe
 * emits for them are delivered, signed, to the webhook route — including duplicates and
 * out-of-order delivery. Skipped unless .env.local has a test-mode STRIPE_SECRET_KEY.
 */
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const key = process.env.STRIPE_SECRET_KEY ?? '';
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET ?? '';
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const enabled =
  /^(sk|rk)_test_/.test(key) &&
  webhookSecret.startsWith('whsec_') &&
  /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(supabaseUrl);

const HANDLED = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
];

describe.skipIf(!enabled)('Stripe billing (sandbox)', () => {
  let stripe: Stripe;
  let admin: SupabaseClient;
  let POST: (request: Request) => Promise<Response>;
  const cleanup: Array<() => Promise<unknown>> = [];
  const prices: Record<'plus' | 'pro', string> = { plus: '', pro: '' };

  beforeAll(async () => {
    stripe = new Stripe(key);
    admin = createClient(supabaseUrl, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
    ({ POST } = await import('@/app/api/stripe/webhook/route'));
    for (const plan of ['plus', 'pro'] as const) {
      const { data } = await stripe.prices.list({ lookup_keys: [`omnix_${plan}_monthly`] });
      if (!data[0]) throw new Error('Run `pnpm stripe:setup` first');
      prices[plan] = data[0].id;
    }
  });

  afterAll(async () => {
    for (const step of cleanup.reverse()) await step().catch(() => undefined);
  });

  /** A local OMNIX user with a linked Stripe customer paying by `card`. */
  async function customer(card: string, testClock?: string) {
    const { data, error } = await admin.auth.admin.createUser({
      email: `stripe-${randomUUID()}@test.local`,
      email_confirm: true,
    });
    if (error) throw error;
    const userId = data.user.id;
    cleanup.push(() => admin.auth.admin.deleteUser(userId));
    const created = await stripe.customers.create({
      email: data.user.email,
      metadata: { user_id: userId },
      ...(testClock ? { test_clock: testClock } : {}),
    });
    if (!testClock) cleanup.push(() => stripe.customers.del(created.id));
    const pm = await stripe.paymentMethods.attach(card, { customer: created.id });
    await stripe.customers.update(created.id, {
      invoice_settings: { default_payment_method: pm.id },
    });
    const link = await admin
      .from('billing_customers')
      .insert({ user_id: userId, stripe_customer_id: created.id });
    if (link.error) throw link.error;
    return { userId, customerId: created.id };
  }

  /** Events Stripe has emitted for this customer since `since`, oldest first. */
  async function eventsFor(customerId: string, since: number, until: (types: string[]) => boolean) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const events: Stripe.Event[] = [];
      for await (const event of stripe.events.list({
        created: { gte: since - 5 },
        types: HANDLED,
        limit: 100,
      })) {
        const object = event.data.object as { customer?: string | null };
        if (object.customer === customerId) events.push(event);
      }
      events.sort((a, b) => a.created - b.created);
      if (until(events.map((e) => e.type))) return events;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error('Stripe did not emit the expected events in time');
  }

  const delivered = new Set<string>();

  /** Waits for an event of this type that hasn't been delivered yet. */
  async function nextEvent(customerId: string, since: number, type: string) {
    const events = await eventsFor(customerId, since, () => true);
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const fresh = (await eventsFor(customerId, since, () => true)).find(
        (e) => e.type === type && !delivered.has(e.id),
      );
      if (fresh) return fresh;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error(`No new ${type} event (saw ${events.length})`);
  }

  async function deliver(event: Stripe.Event) {
    delivered.add(event.id);
    const payload = JSON.stringify(event);
    const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
    const response = await POST(
      new Request('http://localhost/api/stripe/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': signature, 'content-type': 'application/json' },
        body: payload,
      }),
    );
    expect(response.status).toBe(200);
    return ((await response.json()) as { outcome: string }).outcome;
  }

  async function stored(userId: string) {
    const [{ data: rows }, { data: plan }] = await Promise.all([
      admin
        .from('subscriptions')
        .select('plan_id, status, cancel_at_period_end')
        .eq('user_id', userId),
      admin.rpc('user_plan_id', { user_id: userId }),
    ]);
    return { row: rows?.[0], plan };
  }

  const now = () => Math.floor(Date.now() / 1000);

  it('rejects events with a forged signature', async () => {
    const response = await POST(
      new Request('http://localhost/api/stripe/webhook', {
        method: 'POST',
        headers: { 'stripe-signature': `t=${now()},v1=${'0'.repeat(64)}` },
        body: JSON.stringify({ id: 'evt_forged', type: 'customer.subscription.updated' }),
      }),
    );
    expect(response.status).toBe(400);
  });

  it('upgrade, plan changes, duplicates, out-of-order delivery and cancellation', async () => {
    const { userId, customerId } = await customer('pm_card_visa');
    const since = now();

    // Subscribe to Plus.
    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: prices.plus }],
      metadata: { user_id: userId },
    });
    let events = await eventsFor(customerId, since, (t) => t.includes('invoice.paid'));
    for (const event of events) await deliver(event);
    expect(await stored(userId)).toMatchObject({
      row: { plan_id: 'plus', status: 'active' },
      plan: 'plus',
    });

    // Duplicate delivery is recognised and changes nothing.
    expect(await deliver(events[0]!)).toBe('duplicate');

    // Upgrade to Pro, then downgrade back to Plus (prorated, as in the Customer Portal).
    const itemId = subscription.items.data[0]!.id;
    const upgradeAt = now();
    await stripe.subscriptions.update(subscription.id, {
      items: [{ id: itemId, price: prices.pro }],
      proration_behavior: 'create_prorations',
    });
    events = await eventsFor(customerId, upgradeAt, (t) =>
      t.includes('customer.subscription.updated'),
    );
    for (const event of events.filter((e) => e.created >= upgradeAt - 5)) await deliver(event);
    expect((await stored(userId)).plan).toBe('pro');

    const downgradeAt = now();
    await stripe.subscriptions.update(subscription.id, {
      items: [{ id: itemId, price: prices.plus }],
      proration_behavior: 'create_prorations',
    });
    events = await eventsFor(
      customerId,
      downgradeAt,
      (t) => t.filter((type) => type === 'customer.subscription.updated').length >= 2,
    );
    expect((await stored(userId)).plan).toBe('pro'); // nothing delivered yet

    // Out of order: every event so far, newest first. The stored state must still be Stripe's latest.
    for (const event of [...events].reverse()) await deliver(event);
    expect(await stored(userId)).toMatchObject({ row: { plan_id: 'plus' }, plan: 'plus' });

    // Cancel at period end: keeps Plus until then.
    const cancelAt = now();
    await stripe.subscriptions.update(subscription.id, { cancel_at_period_end: true });
    await deliver(await nextEvent(customerId, cancelAt, 'customer.subscription.updated'));
    expect(await stored(userId)).toMatchObject({
      row: { cancel_at_period_end: true, status: 'active' },
      plan: 'plus',
    });

    // Cancelled now: back to Free.
    const endAt = now();
    await stripe.subscriptions.cancel(subscription.id);
    events = await eventsFor(customerId, endAt, (t) => t.includes('customer.subscription.deleted'));
    await deliver(events.find((e) => e.type === 'customer.subscription.deleted')!);
    expect(await stored(userId)).toMatchObject({ row: { status: 'canceled' }, plan: 'free' });
  });

  it('a failed renewal payment marks the subscription past due, inside the grace period', async () => {
    const clock = await stripe.testHelpers.testClocks.create({ frozen_time: now() });
    cleanup.push(() => stripe.testHelpers.testClocks.del(clock.id));
    const { userId, customerId } = await customer('pm_card_visa', clock.id);

    const since = now();
    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: prices.plus }],
      metadata: { user_id: userId },
    });
    let events = await eventsFor(customerId, since, (t) => t.includes('invoice.paid'));
    for (const event of events) await deliver(event);
    expect((await stored(userId)).plan).toBe('plus');

    // The card starts failing; the clock moves past the renewal date.
    const failing = await stripe.paymentMethods.attach('pm_card_chargeCustomerFail', {
      customer: customerId,
    });
    await stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: failing.id },
    });
    await stripe.subscriptions.update(subscription.id, { default_payment_method: failing.id });
    const renewalAt = now();
    await stripe.testHelpers.testClocks.advance(clock.id, {
      frozen_time: clock.frozen_time + 32 * 86_400,
    });
    for (let i = 0; i < 60; i += 1) {
      if ((await stripe.testHelpers.testClocks.retrieve(clock.id)).status === 'ready') break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    events = await eventsFor(customerId, renewalAt, (t) => t.includes('invoice.payment_failed'));
    for (const event of events) await deliver(event);
    const after = await stored(userId);
    expect(after.row?.status).toBe('past_due');
    // The unpaid period started "now" on the test clock, so the 7-day grace still applies.
    expect(after.plan).toBe('plus');
  });
});
