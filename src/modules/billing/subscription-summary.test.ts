// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { summariseSubscription } from './subscription-summary';

const base = {
  status: 'active' as const,
  current_period_start: '2027-01-01T00:00:00.000Z',
  current_period_end: '2027-02-01T00:00:00.000Z',
  cancel_at_period_end: false,
  cancel_at: null,
};

describe('summariseSubscription', () => {
  it('says nothing without a subscription', () => {
    expect(summariseSubscription(null, 'Plus')).toBeNull();
  });

  it('shows the renewal date for an active subscription', () => {
    expect(summariseSubscription(base, 'Plus')).toEqual({
      tone: 'neutral',
      lead: 'Renews on',
      date: base.current_period_end,
    });
  });

  it('shows when a cancelled subscription ends', () => {
    const summary = summariseSubscription(
      { ...base, cancel_at_period_end: true, cancel_at: '2027-01-20T00:00:00.000Z' },
      'Plus',
    );
    expect(summary?.lead).toContain('cancelled');
    expect(summary?.date).toBe('2027-01-20T00:00:00.000Z');
  });

  it('warns about a failed payment with the end of the 7-day grace period', () => {
    const summary = summariseSubscription({ ...base, status: 'past_due' }, 'Pro');
    expect(summary?.tone).toBe('warning');
    expect(summary?.date).toBe('2027-01-08T00:00:00.000Z');
    expect(summary?.after).toBe('to keep Pro.');
  });

  it('says nothing for ended or unpaid subscriptions (the plan shows Free)', () => {
    for (const status of ['canceled', 'unpaid', 'incomplete', 'incomplete_expired'] as const) {
      expect(summariseSubscription({ ...base, status }, 'Plus')).toBeNull();
    }
  });
});
