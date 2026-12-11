import 'server-only';
import { getPublicPlans, type Plan, type PlanId } from '@/modules/billing';

/**
 * Server-side plan resolution. Until subscriptions exist (M6) every user — and every
 * visitor — is on Free. M6 replaces planIdFor with the webhook-synced subscription.
 */
async function planIdFor(userId: string | null): Promise<PlanId> {
  void userId; // used once subscriptions exist (M6)
  return 'free';
}

export async function getPlanFor(userId: string | null): Promise<Plan> {
  const planId = await planIdFor(userId);
  const plan = (await getPublicPlans()).find((p) => p.id === planId);
  if (!plan) throw new Error(`Plan "${planId}" is missing from the plans table`);
  return plan;
}
