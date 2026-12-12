import type { SubscriptionStatus } from './subscription-sync';

/** What the billing page says about a subscription. Pure, so every case is unit-tested. */
export type SubscriptionSummary = {
  tone: 'neutral' | 'warning';
  /** The sentence before the date, e.g. "Renews on". */
  lead: string;
  /** ISO date the sentence refers to. */
  date: string;
  /** Optional sentence after the date. */
  after?: string;
} | null;

const GRACE_DAYS = 7;

export function summariseSubscription(
  subscription: {
    status: SubscriptionStatus;
    current_period_start: string;
    current_period_end: string;
    cancel_at_period_end: boolean;
    cancel_at: string | null;
  } | null,
  planName: string,
): SubscriptionSummary {
  if (!subscription) return null;
  const end = subscription.cancel_at ?? subscription.current_period_end;
  switch (subscription.status) {
    case 'active':
      return subscription.cancel_at_period_end
        ? {
            tone: 'neutral',
            lead: `Your ${planName} plan is cancelled and ends on`,
            date: end,
            after: 'You won’t be charged again.',
          }
        : { tone: 'neutral', lead: 'Renews on', date: subscription.current_period_end };
    case 'trialing':
      return { tone: 'neutral', lead: 'Your trial ends on', date: subscription.current_period_end };
    case 'past_due': {
      const graceEnd = new Date(
        new Date(subscription.current_period_start).getTime() + GRACE_DAYS * 86_400_000,
      ).toISOString();
      return {
        tone: 'warning',
        lead: `Your last payment didn’t go through. Update your card by`,
        date: graceEnd,
        after: `to keep ${planName}.`,
      };
    }
    default:
      return null;
  }
}
