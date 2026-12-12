import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;

/**
 * E2E runs against a production build so the strict (nonce-only) CSP is exercised.
 * Requires the local Supabase stack (`pnpm exec supabase start`); emails are read from Mailpit.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    // Auth flows create real (local) users; run them once, on desktop.
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'] },
      testIgnore: /(auth|tools-account)\.spec\.ts/,
    },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    // Email links must point at this server; Supabase allow-lists localhost:3100.
    // OMNIX_AI_FAKE selects the test-only AI adapter (honoured only against a local stack).
    env: { NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`, OMNIX_AI_FAKE: '1' },
  },
});
