import type { RateLimitRule } from './rules';

export type RateLimitResult = { ok: boolean; retryAfterSeconds: number };

/**
 * Fixed-window limiter held in process memory. Local development and tests only:
 * serverless instances don't share memory, so production uses Upstash.
 */
export function createMemoryLimiter(now: () => number = Date.now) {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    async check(rule: RateLimitRule, key: string): Promise<RateLimitResult> {
      const id = `${rule.id}:${key}`;
      const t = now();
      let entry = windows.get(id);
      if (!entry || entry.resetAt <= t) {
        entry = { count: 0, resetAt: t + rule.windowSeconds * 1000 };
        windows.set(id, entry);
      }
      entry.count += 1;
      const ok = entry.count <= rule.limit;
      return { ok, retryAfterSeconds: ok ? 0 : Math.ceil((entry.resetAt - t) / 1000) };
    },
  };
}
