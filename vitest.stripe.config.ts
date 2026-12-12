import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * `pnpm test:stripe`: billing against a real Stripe sandbox and the local Supabase stack.
 * Needs STRIPE_SECRET_KEY (a test-mode key) in .env.local; skipped otherwise.
 */
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      'server-only': fileURLToPath(new URL('./tests/stripe/server-only.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/stripe/**/*.test.ts'],
    setupFiles: ['./tests/stripe/env.ts'],
    testTimeout: 180_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
