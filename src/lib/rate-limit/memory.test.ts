import { createMemoryLimiter } from './memory';

describe('createMemoryLimiter', () => {
  const rule = { id: 'test', limit: 2, windowSeconds: 60 };

  it('allows up to the limit, then blocks with a retry time', async () => {
    let now = 0;
    const limiter = createMemoryLimiter(() => now);
    expect((await limiter.check(rule, 'k')).ok).toBe(true);
    expect((await limiter.check(rule, 'k')).ok).toBe(true);
    now = 15_000;
    expect(await limiter.check(rule, 'k')).toEqual({ ok: false, retryAfterSeconds: 45 });
  });

  it('keeps keys independent and resets after the window', async () => {
    let now = 0;
    const limiter = createMemoryLimiter(() => now);
    await limiter.check(rule, 'a');
    await limiter.check(rule, 'a');
    expect((await limiter.check(rule, 'b')).ok).toBe(true);
    now = 60_000;
    expect((await limiter.check(rule, 'a')).ok).toBe(true);
  });
});
