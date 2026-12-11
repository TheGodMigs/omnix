import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { headers } from 'next/headers';
import { createMemoryLimiter, type RateLimitResult } from './memory';
import type { RateLimitRule } from './rules';

export { RULES } from './rules';

type Limiter = { check(rule: RateLimitRule, key: string): Promise<RateLimitResult> };

function createUpstashLimiter(redis: Redis): Limiter {
  const cache = new Map<string, Ratelimit>();
  return {
    async check(rule, key) {
      let limiter = cache.get(rule.id);
      if (!limiter) {
        limiter = new Ratelimit({
          redis,
          prefix: 'omnix:rl',
          limiter: Ratelimit.slidingWindow(rule.limit, `${rule.windowSeconds} s`),
        });
        cache.set(rule.id, limiter);
      }
      const result = await limiter.limit(`${rule.id}:${key}`);
      return {
        ok: result.success,
        retryAfterSeconds: result.success
          ? 0
          : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)),
      };
    },
  };
}

let limiter: Limiter | undefined;

function getLimiter(): Limiter {
  if (limiter) return limiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    limiter = createUpstashLimiter(new Redis({ url, token }));
  } else if (process.env.VERCEL) {
    // Fail closed on deployed environments rather than silently losing protection.
    throw new Error('Rate limiting requires UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.');
  } else {
    limiter = createMemoryLimiter();
  }
  return limiter;
}

/** Hashes identifiers (emails) so they are never stored in plain text. */
async function digest(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Client IP as reported by the platform proxy (Vercel sets x-forwarded-for). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0]?.trim() || h.get('x-real-ip') || 'unknown';
}

/** Checks every rule; all must pass. */
export async function rateLimit(
  checks: Array<{ rule: RateLimitRule; key: string }>,
): Promise<RateLimitResult> {
  const l = getLimiter();
  let worst: RateLimitResult = { ok: true, retryAfterSeconds: 0 };
  for (const { rule, key } of checks) {
    const result = await l.check(rule, await digest(key));
    if (!result.ok && result.retryAfterSeconds >= worst.retryAfterSeconds) worst = result;
  }
  return worst;
}
