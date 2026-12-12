import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * `pnpm test:ai`: AI credit metering against the local Supabase stack, with the
 * test-only fake adapter (no AI provider is called). Needs `pnpm db:start` and `pnpm env:local`.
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
    include: ['tests/ai/**/*.test.ts'],
    setupFiles: ['./tests/stripe/env.ts'],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
