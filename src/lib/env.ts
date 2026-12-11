import { z } from 'zod';

/**
 * Public (browser-safe) environment. Each variable must be referenced literally
 * (process.env.NEXT_PUBLIC_X) so Next.js can inline it at build time.
 * Server-only variables get their own module guarded by 'server-only' in M2.
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
});

export const publicEnv = publicEnvSchema.parse({
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
});
