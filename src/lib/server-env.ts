import 'server-only';
import { z } from 'zod';

/**
 * Server-only secrets (CLAUDE.md rule 4). All optional so the app still builds and runs
 * without billing or AI; features that need one check for it and are hidden when it is absent.
 */
const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  STRIPE_SECRET_KEY: z
    .string()
    .regex(/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/, 'must be a Stripe secret or restricted key')
    .optional(),
  STRIPE_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9_]+$/, 'must be a Stripe webhook signing secret')
    .optional(),
  ANTHROPIC_API_KEY: z
    .string()
    .regex(/^sk-ant-[A-Za-z0-9_-]+$/, 'must be an Anthropic API key')
    .optional(),
  /** '1' selects the test-only AI adapter, and only on a local stack (see lib/ai). */
  OMNIX_AI_FAKE: z.enum(['1']).optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  cached ??= serverEnvSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || undefined,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || undefined,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || undefined,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY || undefined,
    OMNIX_AI_FAKE: process.env.OMNIX_AI_FAKE || undefined,
  });
  return cached;
}
