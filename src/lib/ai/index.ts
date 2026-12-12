import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { CreditLimitError } from '@/lib/errors';
import { publicEnv } from '@/lib/env';
import { serverEnv } from '@/lib/server-env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { MeterDeps } from './metering';
import { AI_FEATURE_ROUTING, DAILY_CREDIT_CEILING, type AIFeature } from './pricing';
import { createAnthropicProvider } from './providers/anthropic';
import { createFakeProvider } from './providers/fake';
import type { AIProvider } from './types';

export { runMetered } from './metering';
export { AI_FEATURE_ROUTING, type AIFeature } from './pricing';
export type { AIProvider } from './types';

/**
 * The test-only adapter is allowed only when explicitly asked for, never on Vercel, and only
 * against a local Supabase stack, so it cannot be selected in any deployed environment.
 */
export function fakeAIAllowed(): boolean {
  return (
    serverEnv().OMNIX_AI_FAKE === '1' &&
    !process.env.VERCEL &&
    /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(publicEnv.NEXT_PUBLIC_SUPABASE_URL)
  );
}

/** True when AI features can run: a provider key (or the local fake) and the service role. */
export function aiConfigured(): boolean {
  const env = serverEnv();
  return Boolean(env.SUPABASE_SERVICE_ROLE_KEY && (env.ANTHROPIC_API_KEY || fakeAIAllowed()));
}

let anthropic: AIProvider | undefined;

/** The provider and model for a feature, per AI_FEATURE_ROUTING. */
export function routeFor(
  feature: AIFeature,
): { provider: AIProvider; model: string } & Omit<
  (typeof AI_FEATURE_ROUTING)[AIFeature],
  'provider' | 'model'
> {
  // Only one provider exists today; `route.provider` picks the adapter once there are more.
  const { maxTokens, effort, model } = AI_FEATURE_ROUTING[feature];
  const rest = { maxTokens, effort };
  if (fakeAIAllowed()) return { provider: createFakeProvider(), model: 'fake-model', ...rest };
  const key = serverEnv().ANTHROPIC_API_KEY;
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set');
  anthropic ??= createAnthropicProvider(key);
  return { provider: anthropic, model, ...rest };
}

/**
 * Credit bookkeeping through the database's security-definer functions. They are callable
 * only with the service role, so users cannot settle or refund their own requests.
 */
export function creditLedger(): MeterDeps {
  const admin = createSupabaseAdminClient();
  return {
    async reserve({ userId, feature, provider, model, credits }) {
      const { data, error } = await admin.rpc('ai_reserve', {
        user_id: userId,
        feature,
        provider,
        model,
        credits,
        daily_cap: DAILY_CREDIT_CEILING,
      });
      if (error) {
        if (error.hint === 'ai_credits') throw new CreditLimitError('allowance');
        if (error.hint === 'ai_daily_cap') throw new CreditLimitError('daily');
        throw new Error(`Could not reserve credits: ${error.message}`);
      }
      return String(data);
    },
    async settle(usageId, usage) {
      const { data, error } = await admin.rpc('ai_settle', {
        usage_id: usageId,
        input_tokens: usage.input,
        output_tokens: usage.output,
        cost_microusd: usage.costMicrousd,
        credits: usage.credits,
      });
      if (error) throw new Error(`Could not settle credits: ${error.message}`);
      return data === null ? null : Number(data);
    },
    async fail(usageId) {
      const { data, error } = await admin.rpc('ai_fail', { usage_id: usageId });
      if (error) throw new Error(`Could not refund credits: ${error.message}`);
      return Boolean(data);
    },
  };
}

export type AIAllowance = {
  allowance: number;
  used: number;
  remaining: number;
  periodEnd: string;
};

const allowanceRows = z
  .array(
    z.object({
      allowance: z.number().int(),
      used: z.number().int(),
      remaining: z.number().int(),
      period_end: z.string(),
    }),
  )
  .length(1);

/** What the user has left this period (read as the user: they may only see their own). */
export async function getAllowance(supabase: SupabaseClient, userId: string): Promise<AIAllowance> {
  const { data, error } = await supabase.rpc('ai_allowance', { user_id: userId });
  if (error) throw new Error(`Could not read the AI allowance: ${error.message}`);
  const [row] = allowanceRows.parse(data);
  return {
    allowance: row!.allowance,
    used: row!.used,
    remaining: row!.remaining,
    periodEnd: row!.period_end,
  };
}
