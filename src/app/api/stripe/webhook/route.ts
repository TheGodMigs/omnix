import { NextResponse } from 'next/server';
import { getStripe, billingConfigured } from '@/lib/stripe';
import { serverEnv } from '@/lib/server-env';
import { handleStripeEvent, stripeSyncDeps } from '@/modules/billing/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Stripe → OMNIX. Signature-verified, idempotent, order-safe (see subscription-sync.ts). */
export async function POST(request: Request) {
  if (!billingConfigured()) {
    return NextResponse.json({ error: 'Billing is not configured' }, { status: 503 });
  }
  const signature = request.headers.get('stripe-signature');
  if (!signature) return NextResponse.json({ error: 'Missing signature' }, { status: 400 });

  const body = await request.text();
  if (body.length > 512 * 1024) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      serverEnv().STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  try {
    const outcome = await handleStripeEvent(stripeSyncDeps(), event);
    return NextResponse.json({ received: true, outcome });
  } catch (error) {
    // Logged without payload data; Stripe retries non-2xx responses with backoff.
    console.error(`Stripe webhook ${event.type} ${event.id} failed:`, (error as Error).message);
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
