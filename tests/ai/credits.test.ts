import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { creditLedger, getAllowance } from '@/lib/ai';
import { runMetered } from '@/lib/ai/metering';
import { createFakeProvider, FAKE_FAIL_MARKER } from '@/lib/ai/providers/fake';
import { CreditLimitError } from '@/lib/errors';

/**
 * M7 exit criterion: credits are debited exactly once per request and refunded on failure,
 * checked against the real database functions with the test-only fake adapter.
 * Runs only against a local Supabase stack (`pnpm db:start`, `pnpm env:local`).
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const local = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) && key.length > 0;

describe.runIf(local)('AI credit metering (local database)', () => {
  let admin: SupabaseClient;
  let userId: string;

  const request = (prompt = 'Write the "Market" section.', commit = async (t: string) => t) => ({
    userId,
    feature: 'planner.section' as const,
    model: 'fake-model',
    maxTokens: 8000,
    system: 'system',
    messages: [{ role: 'user' as const, content: prompt }],
    commit,
  });

  const usageRows = async () => {
    const { data, error } = await admin
      .from('ai_usage')
      .select('status, credits, reserved_credits')
      .eq('user_id', userId)
      .order('created_at');
    if (error) throw error;
    return data;
  };
  const remaining = async () => (await getAllowance(admin, userId)).remaining;

  beforeAll(async () => {
    admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await admin.auth.admin.createUser({
      email: `ai-credits-${crypto.randomUUID()}@test.local`,
      email_confirm: true,
    });
    if (error) throw error;
    userId = data.user.id;
  });

  afterAll(async () => {
    if (userId) await admin.auth.admin.deleteUser(userId);
  });

  it('starts with the Free allowance', async () => {
    expect(await getAllowance(admin, userId)).toMatchObject({
      allowance: 50,
      used: 0,
      remaining: 50,
    });
  });

  it('charges a successful request once, for its actual usage', async () => {
    const { result, credits } = await runMetered(creditLedger(), createFakeProvider(0), request());
    expect(result).toContain('Test output from the local fake AI adapter');
    expect(credits).toBe(1);
    expect(await usageRows()).toEqual([{ status: 'succeeded', credits: 1, reserved_credits: 5 }]);
    expect(await remaining()).toBe(49);
  });

  it('refunds a request whose provider fails part-way', async () => {
    await expect(
      runMetered(creditLedger(), createFakeProvider(0), request(`Write it. ${FAKE_FAIL_MARKER}`)),
    ).rejects.toMatchObject({ reason: 'unavailable' });
    expect((await usageRows()).at(-1)).toEqual({
      status: 'failed',
      credits: 0,
      reserved_credits: 5,
    });
    expect(await remaining()).toBe(49);
  });

  it('refunds a request whose result cannot be saved', async () => {
    await expect(
      runMetered(
        creditLedger(),
        createFakeProvider(0),
        request(undefined, async () => Promise.reject(new Error('save failed'))),
      ),
    ).rejects.toThrow('save failed');
    expect((await usageRows()).at(-1)?.status).toBe('failed');
    expect(await remaining()).toBe(49);
  });

  it('ignores a repeated settle or refund', async () => {
    const ledger = creditLedger();
    const [first] = await usageRows()
      .then(() =>
        admin.from('ai_usage').select('id').eq('user_id', userId).eq('status', 'succeeded'),
      )
      .then((r) => r.data ?? []);
    expect(
      await ledger.settle(String(first!.id), { input: 1, output: 1, costMicrousd: 1, credits: 1 }),
    ).toBeNull();
    expect(await ledger.fail(String(first!.id))).toBe(false);
    expect(await remaining()).toBe(49);
  });

  it('lets only one of two simultaneous requests through when there is room for one', async () => {
    // Leave 6 credits: each request reserves 5.
    const ledger = creditLedger();
    const hold = await ledger.reserve({
      userId,
      feature: 'planner.section',
      provider: 'fake',
      model: 'fake-model',
      credits: 43,
    });
    expect(await remaining()).toBe(6);

    const results = await Promise.allSettled([
      runMetered(ledger, createFakeProvider(5), request()),
      runMetered(ledger, createFakeProvider(5), request()),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected');
    expect(rejected?.status === 'rejected' && rejected.reason).toBeInstanceOf(CreditLimitError);

    await ledger.fail(hold);
    expect(await remaining()).toBe(48);
  });
});
