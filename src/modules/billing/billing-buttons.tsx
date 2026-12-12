'use client';

import { useActionState } from 'react';
import { FormMessage } from '@/components/ui/form-message';
import { SubmitButton } from '@/components/ui/submit-button';
import { openBillingPortal, startCheckout, type BillingActionState } from './actions';

/** "Upgrade to Plus/Pro": posts to the server, which redirects to Stripe Checkout. */
export function CheckoutButton({ plan, planName }: { plan: 'plus' | 'pro'; planName: string }) {
  const [state, action] = useActionState<BillingActionState, FormData>(startCheckout, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="plan" value={plan} />
      <SubmitButton
        pendingLabel="Opening checkout…"
        variant={plan === 'pro' ? 'primary' : 'secondary'}
      >
        Upgrade to {planName}
      </SubmitButton>
      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
    </form>
  );
}

/** Opens the Stripe Customer Portal: change plan, cancel, update card, invoices. */
export function ManageSubscriptionButton() {
  const [state, action] = useActionState<BillingActionState, FormData>(
    () => openBillingPortal(),
    undefined,
  );
  return (
    <form action={action} className="flex flex-col gap-3">
      <SubmitButton pendingLabel="Opening Stripe…" variant="secondary" className="self-start">
        Manage subscription
      </SubmitButton>
      {state?.error ? <FormMessage tone="error">{state.error}</FormMessage> : null}
    </form>
  );
}
