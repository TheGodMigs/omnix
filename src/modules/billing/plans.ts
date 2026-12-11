import { z } from 'zod';

/**
 * Plan catalogue. Until M2 introduces the `plans` table this module is the single
 * source of pricing and limits; in M2 it becomes the seed for that table and
 * getPublicPlans() reads from the database instead. Components never hard-code prices.
 * `null` means unlimited.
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

const catalogue: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Everyday tools and a first business plan.',
    priceCents: 0,
    currency: 'usd',
    limits: {
      projects: 3,
      monthlyCredits: 50,
      historyDays: 30,
      favorites: 20,
      batchFiles: 1,
      exports: ['markdown'],
      support: 'email',
    },
  },
  {
    id: 'plus',
    name: 'Plus',
    tagline: 'More room for side projects and steady AI use.',
    priceCents: 799,
    currency: 'usd',
    limits: {
      projects: 25,
      monthlyCredits: 600,
      historyDays: 365,
      favorites: null,
      batchFiles: 20,
      exports: ['markdown'],
      support: 'email',
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    tagline: 'For founders running real work through OMNIX.',
    priceCents: 1999,
    currency: 'usd',
    limits: {
      projects: null,
      monthlyCredits: 2000,
      historyDays: null,
      favorites: null,
      batchFiles: 100,
      exports: ['markdown', 'pdf', 'docx'],
      support: 'priority-email',
    },
  },
];

export async function getPublicPlans(): Promise<Plan[]> {
  return z.array(planSchema).parse(catalogue);
}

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
