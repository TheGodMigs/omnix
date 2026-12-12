import { AIProviderError, CreditLimitError } from '@/lib/errors';
import { runMetered, type MeterDeps } from './metering';
import { createFakeProvider, FAKE_FAIL_MARKER } from './providers/fake';
import type { AIProvider } from './types';

function ledger(options: { refuse?: CreditLimitError } = {}) {
  const calls: string[] = [];
  const deps: MeterDeps = {
    reserve: vi.fn(async ({ credits }) => {
      if (options.refuse) throw options.refuse;
      calls.push(`reserve:${credits}`);
      return 'usage-1';
    }),
    settle: vi.fn(async (_id, usage) => {
      calls.push(`settle:${usage.credits}`);
      return usage.credits;
    }),
    fail: vi.fn(async () => {
      calls.push('fail');
      return true;
    }),
  };
  return { deps, calls };
}

const request = (overrides: Partial<Parameters<typeof runMetered>[2]> = {}) => ({
  userId: 'u1',
  feature: 'planner.section' as const,
  model: 'fake-model',
  maxTokens: 8000,
  system: 'system',
  messages: [{ role: 'user' as const, content: 'Write the "Market" section.' }],
  commit: vi.fn(async (text: string) => text.length),
  ...overrides,
});

describe('runMetered', () => {
  it('reserves, streams, stores the result, then settles exactly once', async () => {
    const { deps, calls } = ledger();
    const chunks: string[] = [];
    const req = request({ onText: (t) => chunks.push(t) });
    const { result, credits } = await runMetered(deps, createFakeProvider(0), req);

    expect(chunks.join('')).toContain('Test output from the local fake AI adapter for the Market');
    expect(req.commit).toHaveBeenCalledOnce();
    expect(result).toBe(chunks.join('').length);
    expect(credits).toBe(1);
    expect(calls).toEqual(['reserve:5', 'settle:1']);
    expect(deps.fail).not.toHaveBeenCalled();
  });

  it('refunds in full when the provider fails part-way, and stores nothing', async () => {
    const { deps, calls } = ledger();
    const req = request({
      messages: [{ role: 'user', content: `Write the "Risks" section. ${FAKE_FAIL_MARKER}` }],
    });
    await expect(runMetered(deps, createFakeProvider(0), req)).rejects.toMatchObject({
      reason: 'unavailable',
    });
    expect(calls).toEqual(['reserve:5', 'fail']);
    expect(req.commit).not.toHaveBeenCalled();
  });

  it('refunds when the result cannot be stored', async () => {
    const { deps, calls } = ledger();
    const req = request({ commit: vi.fn(async () => Promise.reject(new Error('db down'))) });
    await expect(runMetered(deps, createFakeProvider(0), req)).rejects.toThrow('db down');
    expect(calls).toEqual(['reserve:5', 'fail']);
  });

  it('charges a cancelled request for what it produced, without storing it', async () => {
    const { deps, calls } = ledger();
    const abort = new AbortController();
    const req = request({
      signal: abort.signal,
      onText: () => abort.abort(),
    });
    await expect(runMetered(deps, createFakeProvider(0), req)).rejects.toBeInstanceOf(
      AIProviderError,
    );
    expect(calls).toEqual(['reserve:5', 'settle:1']);
    expect(req.commit).not.toHaveBeenCalled();
  });

  it('refunds a refusal and an empty answer', async () => {
    const refusing: AIProvider = {
      id: 'x',
      async *stream() {
        throw new AIProviderError('refused');
      },
    };
    const silent: AIProvider = {
      id: 'x',
      async *stream() {
        yield { type: 'usage', input: 10, output: 0 };
      },
    };
    for (const provider of [refusing, silent]) {
      const { deps, calls } = ledger();
      await expect(runMetered(deps, provider, request())).rejects.toBeInstanceOf(AIProviderError);
      expect(calls).toEqual(['reserve:5', 'fail']);
    }
  });

  it('does not call the provider when the allowance is used up', async () => {
    const { deps } = ledger({ refuse: new CreditLimitError('allowance') });
    const provider = { id: 'x', stream: vi.fn() } as unknown as AIProvider;
    await expect(runMetered(deps, provider, request())).rejects.toBeInstanceOf(CreditLimitError);
    expect(provider.stream).not.toHaveBeenCalled();
  });
});
