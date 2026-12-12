import 'server-only';
import Stripe from 'stripe';
import { serverEnv } from '@/lib/server-env';

let client: Stripe | undefined;

/** True when checkout and the webhook can work: Stripe key, webhook secret and service role. */
export function billingConfigured(): boolean {
  const env = serverEnv();
  return Boolean(
    env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

/** True when the Stripe key is a test-mode key: no real card is ever charged. */
export function stripeTestMode(): boolean {
  return /^(sk|rk)_test_/.test(serverEnv().STRIPE_SECRET_KEY ?? '');
}

export function getStripe(): Stripe {
  const key = serverEnv().STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  client ??= new Stripe(key, {
    appInfo: { name: 'OMNIX' },
    maxNetworkRetries: 2,
    timeout: 20_000,
  });
  return client;
}

export type { Stripe };
