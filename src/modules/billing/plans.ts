import { z } from 'zod';

/**
 * Plan catalogue types and presentation helpers. Prices and limits live in the
 * `plans` table (supabase/migrations) and are read by plans-repository.ts.
 * Components never hard-code prices. `null` means unlimited.
 */
export const PLAN_IDS = ['free', 'plus', 'pro'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export const planLimitsSchema = z.object({
  projects: z.number().int().positive().nullable(),
  monthlyCredits: z.number().int().nonnegative(),
  historyDays: z.number().int().positive().nullable(),
  favorites: z.number().int().positive().nullable(),
  batchFiles: z.number().int().positive(),
  exports: z.array(z.enum(['markdown', 'pdf', 'docx'])).min(1),
  support: z.enum(['email', 'priority-email']),
});

export const planSchema = z.object({
  id: z.enum(PLAN_IDS),
  name: z.string().min(1),
  tagline: z.string().min(1),
  priceCents: z.number().int().nonnegative(),
  currency: z.literal('usd'),
  limits: planLimitsSchema,
});

export type Plan = z.infer<typeof planSchema>;
export type PlanLimits = z.infer<typeof planLimitsSchema>;

/** Shape of a row in public.plans (snake_case), mapped to the app's Plan type. */
export const planRowSchema = z
  .object({
    id: z.enum(PLAN_IDS),
    name: z.string().min(1),
    tagline: z.string().min(1),
    price_cents: z.number().int().nonnegative(),
    currency: z.literal('usd'),
    limits: z.object({
      projects: z.number().int().positive().nullable(),
      monthly_credits: z.number().int().nonnegative(),
      history_days: z.number().int().positive().nullable(),
      favorites: z.number().int().positive().nullable(),
      batch_files: z.number().int().positive(),
      exports: z.array(z.enum(['markdown', 'pdf', 'docx'])).min(1),
      support: z.enum(['email', 'priority-email']),
    }),
  })
  .transform((row): Plan => ({
    id: row.id,
    name: row.name,
    tagline: row.tagline,
    priceCents: row.price_cents,
    currency: row.currency,
    limits: {
      projects: row.limits.projects,
      monthlyCredits: row.limits.monthly_credits,
      historyDays: row.limits.history_days,
      favorites: row.limits.favorites,
      batchFiles: row.limits.batch_files,
      exports: row.limits.exports,
      support: row.limits.support,
    },
  }));

export function formatPrice(plan: Pick<Plan, 'priceCents' | 'currency'>): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: plan.currency.toUpperCase(),
    minimumFractionDigits: plan.priceCents % 100 === 0 ? 0 : 2,
  }).format(plan.priceCents / 100);
}

const EXPORT_LABELS = { markdown: 'Markdown', pdf: 'PDF', docx: 'DOCX' } as const;

/** Human-readable limit rows, shared by the pricing cards and comparison table. */
export function describeLimits(limits: PlanLimits): Array<{ label: string; value: string }> {
  const unlimited = (n: number | null, unit = '') =>
    n === null ? 'Unlimited' : `${n.toLocaleString('en-US')}${unit}`;
  return [
    { label: 'Saved projects', value: unlimited(limits.projects) },
    { label: 'AI credits / month', value: limits.monthlyCredits.toLocaleString('en-US') },
    {
      label: 'Batch processing',
      value: limits.batchFiles === 1 ? 'Single file' : `Up to ${limits.batchFiles} files`,
    },
    {
      label: 'Activity history',
      value:
        limits.historyDays === null
          ? 'Unlimited'
          : limits.historyDays >= 365
            ? `${limits.historyDays / 365} year`
            : `${limits.historyDays} days`,
    },
    { label: 'Favorites', value: unlimited(limits.favorites) },
    { label: 'Plan exports', value: limits.exports.map((e) => EXPORT_LABELS[e]).join(', ') },
    { label: 'Support', value: limits.support === 'priority-email' ? 'Priority email' : 'Email' },
  ];
}
