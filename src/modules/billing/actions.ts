'use server';

import type { Route } from 'next';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { publicEnv } from '@/lib/env';
import { getPlanFor } from '@/lib/entitlements';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { billingConfigured, getStripe } from '@/lib/stripe';
import { getCurrentUser } from '@/lib/supabase/server';
import { getPublicPlans } from './plans-repository';
import { findCustomerId, getOrCreateCustomerId, priceForPlan } from './stripe-server';

export type BillingActionState = { error: string } | undefined;

const UNAVAILABLE = { error: 'Paid plans aren’t available yet.' };
const FAILED = { error: 'Stripe couldn’t be reached. Try again in a moment.' };

async function billingUser(): Promise<{ id: string; email?: string } | { error: string }> {
  if (!billingConfigured()) return UNAVAILABLE;
  const user = await getCurrentUser();
  if (!user) return { error: 'Your session has ended. Sign in again.' };
  const limited = await rateLimit([{ rule: RULES.billingByUser, key: user.id }]);
  if (!limited.ok) return { error: 'Too many attempts. Try again in a few minutes.' };
  return { id: user.id, email: user.email };
}

const billingUrl = (query = '') => `${publicEnv.NEXT_PUBLIC_SITE_URL}/app/billing${query}`;

async function portalUrl(customerId: string): Promise<string> {
  const session = await getStripe().billingPortal.sessions.create({
    customer: customerId,
    return_url: billingUrl(),
  });
  return session.url;
}

const checkoutInput = z.object({ plan: z.enum(['plus', 'pro']) });

/**
 * Starts Stripe Checkout for a paid plan. Someone who already pays is sent to the Customer
 * Portal instead, where plan changes are prorated, so nobody ends up with two subscriptions.
 */
export async function startCheckout(
  _previous: BillingActionState,
  formData: FormData,
): Promise<BillingActionState> {
  const parsed = checkoutInput.safeParse({ plan: formData.get('plan') });
  if (!parsed.success) return { error: 'Choose a plan.' };
  const user = await billingUser();
  if ('error' in user) return user;

  let destination: string;
  try {
    const current = await getPlanFor(user.id);
    const customerId = await getOrCreateCustomerId(user);
    if (current.id !== 'free') {
      destination = await portalUrl(customerId);
    } else {
      const plan = (await getPublicPlans()).find((p) => p.id === parsed.data.plan);
      if (!plan) return UNAVAILABLE;
      const price = await priceForPlan(plan);
      const session = await getStripe().checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        client_reference_id: user.id,
        line_items: [{ price: price.id, quantity: 1 }],
        subscription_data: { metadata: { user_id: user.id } },
        success_url: billingUrl('?checkout=success&session_id={CHECKOUT_SESSION_ID}'),
        cancel_url: billingUrl('?checkout=cancelled'),
      });
      if (!session.url) return FAILED;
      destination = session.url;
    }
  } catch (error) {
    console.error('Checkout failed:', (error as Error).message);
    return FAILED;
  }
  redirect(destination as Route);
}

/** Opens the Stripe Customer Portal: change plan, cancel, update card, invoices. */
export async function openBillingPortal(): Promise<BillingActionState> {
  const user = await billingUser();
  if ('error' in user) return user;
  let destination: string;
  try {
    const customerId = await findCustomerId(user.id);
    if (!customerId) return { error: 'You don’t have a subscription to manage yet.' };
    destination = await portalUrl(customerId);
  } catch (error) {
    console.error('Billing portal failed:', (error as Error).message);
    return FAILED;
  }
  redirect(destination as Route);
}
