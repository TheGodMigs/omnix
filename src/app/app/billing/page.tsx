import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { FormMessage } from '@/components/ui/form-message';
import { getPlanFor } from '@/lib/entitlements';
import { billingConfigured, stripeTestMode } from '@/lib/stripe';
import { getCurrentUser } from '@/lib/supabase/server';
import {
  CheckoutButton,
  ManageSubscriptionButton,
  PlanCard,
  SubscriptionStatus,
  formatPrice,
  getPublicPlans,
  summariseSubscription,
} from '@/modules/billing';
import { confirmCheckoutSession, getBillingOverview } from '@/modules/billing/server';

export const metadata: Metadata = { title: 'Plans and billing' };

export default async function BillingPage({ searchParams }: PageProps<'/app/billing'>) {
  const user = await getCurrentUser();
  if (!user) redirect('/sign-in?next=/app/billing');

  const raw = await searchParams;
  const configured = billingConfigured();

  // Back from Stripe Checkout: store the new subscription now rather than wait for the webhook.
  let checkoutNotice: 'success' | 'pending' | 'cancelled' | null = null;
  if (raw.checkout === 'success' && configured) {
    try {
      checkoutNotice = (await confirmCheckoutSession(raw.session_id, user.id))
        ? 'success'
        : 'pending';
    } catch (error) {
      console.error('Checkout confirmation failed:', (error as Error).message);
      checkoutNotice = 'pending';
    }
  } else if (raw.checkout === 'cancelled') {
    checkoutNotice = 'cancelled';
  }

  const [plans, plan, overview] = await Promise.all([
    getPublicPlans(),
    getPlanFor(user.id),
    getBillingOverview(),
  ]);
  const summary = summariseSubscription(overview.subscription, plan.name);
  const paying = plan.id !== 'free';

  return (
    <div className="container-page flex flex-col gap-10 py-10">
      <header className="flex flex-col gap-2">
        <p className="label">Billing</p>
        <h1 className="text-3xl font-semibold">Plans and billing</h1>
        <p className="max-w-[65ch] text-sm text-fg-muted">
          Your plan sets how many projects you can save and how much history OMNIX keeps. Prices are
          in USD, billed monthly, plus sales tax or VAT where it applies. Payments are handled by
          Stripe; OMNIX never sees your card.
        </p>
      </header>

      {checkoutNotice === 'success' ? (
        <FormMessage tone="success">{`Thanks! You’re now on ${plan.name}.`}</FormMessage>
      ) : checkoutNotice === 'pending' ? (
        <FormMessage tone="success">
          Thanks! Your payment is being confirmed; your plan will update in a few moments.
        </FormMessage>
      ) : checkoutNotice === 'cancelled' ? (
        <FormMessage tone="success">Checkout was cancelled. You haven’t been charged.</FormMessage>
      ) : null}

      {configured && stripeTestMode() ? (
        <p className="rounded-md border border-line px-3 py-2.5 text-sm text-fg-muted">
          Payments are in Stripe test mode: no real card is charged.
        </p>
      ) : null}

      <section
        aria-labelledby="current-heading"
        className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-6"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="current-heading" className="text-lg font-semibold">
            Your plan
          </h2>
          <Badge tone="accent">{plan.name}</Badge>
          <span className="font-mono text-sm text-fg-muted tabular-nums">
            {formatPrice(plan)} / month
          </span>
        </div>
        {summary ? (
          <SubscriptionStatus summary={summary} />
        ) : (
          <p className="text-sm text-fg-muted">
            {paying ? 'Your subscription is active.' : 'You’re on the free plan. Upgrade any time.'}
          </p>
        )}
        {configured && overview.hasCustomer ? (
          <div className="flex flex-col gap-2">
            <ManageSubscriptionButton />
            <p className="text-sm text-fg-muted">
              Change or cancel your plan, update your card and download invoices on Stripe.
            </p>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="plans-heading" className="flex flex-col gap-4">
        <h2 id="plans-heading" className="text-lg font-semibold">
          Plans
        </h2>
        {!configured ? (
          <p className="text-sm text-fg-muted">
            Paid plans aren’t available yet. Everything on Free keeps working.
          </p>
        ) : null}
        <div className="grid gap-4 lg:grid-cols-3">
          {plans.map((p) => (
            <PlanCard key={p.id} plan={p} badge={p.id === plan.id ? 'Current plan' : undefined}>
              {configured && !paying && p.id !== 'free' ? (
                <CheckoutButton plan={p.id} planName={p.name} />
              ) : configured && paying && p.id !== plan.id && p.id !== 'free' ? (
                <p className="text-sm text-fg-muted">
                  Switch with Manage subscription; the change is prorated.
                </p>
              ) : null}
            </PlanCard>
          ))}
        </div>
      </section>
    </div>
  );
}
