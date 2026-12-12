import 'server-only';
import { EntitlementError, type EntitlementFeature } from '@/lib/errors';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getPublicPlans, PLAN_IDS, type Plan, type PlanId } from '@/modules/billing';

/**
 * Server-side plan resolution and checks (CLAUDE.md rule 3). The plan comes from the
 * database function user_plan_id(), which reads the webhook-synced subscriptions table and
 * applies the past_due grace period; the same function backs the database's limit triggers,
 * so the app and the database always agree. Client-side gating is only cosmetic.
 */
async function planIdFor(userId: string | null): Promise<PlanId> {
  if (!userId) return 'free';
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('user_plan_id', { user_id: userId });
  if (error) throw new Error(`Could not resolve the plan: ${error.message}`);
  const planId = PLAN_IDS.find((id) => id === data);
  if (!planId) throw new Error(`Unknown plan "${String(data)}"`);
  return planId;
}

export async function getPlanFor(userId: string | null): Promise<Plan> {
  const planId = await planIdFor(userId);
  const plan = (await getPublicPlans()).find((p) => p.id === planId);
  if (!plan) throw new Error(`Plan "${planId}" is missing from the plans table`);
  return plan;
}

/**
 * Throws EntitlementError unless the user may do this now. Database triggers enforce the
 * same limits, so this is the friendly first check, not the only one.
 */
export async function requireEntitlement(
  userId: string,
  feature: EntitlementFeature,
): Promise<Plan> {
  const plan = await getPlanFor(userId);
  if (feature === 'projects.create') {
    const limit = plan.limits.projects;
    if (limit === null) return plan;
    const supabase = await createSupabaseServerClient();
    const { count, error } = await supabase
      .from('projects')
      .select('id', { count: 'exact', head: true });
    if (error) throw new Error(`Could not count projects: ${error.message}`);
    if ((count ?? 0) >= limit) throw new EntitlementError(feature, limit);
  }
  // The credit allowance itself is enforced atomically by ai_reserve (lib/ai).
  if (feature === 'ai.generate' && plan.limits.monthlyCredits <= 0) {
    throw new EntitlementError(feature, 0);
  }
  if (feature === 'export.pdf' && !plan.limits.exports.includes('pdf')) {
    throw new EntitlementError(feature);
  }
  if (feature === 'export.docx' && !plan.limits.exports.includes('docx')) {
    throw new EntitlementError(feature);
  }
  return plan;
}
