/**
 * AI cost control (ARCHITECTURE §8): feature routing, per-model prices and credit math.
 * This is configuration, not product logic: change a model or price here without touching
 * features. Prices must match the provider's current pricing page; checked 2026-12-12 at
 * platform.claude.com/docs/en/about-claude/pricing.
 */

/** 1 credit = $0.001 of provider cost at list price, i.e. 1,000 micro-dollars. */
export const CREDIT_MICROUSD = 1000;

/**
 * Abuse protection on top of the monthly allowance: at most this many credits in any
 * rolling 24 hours (about 150 plan sections on the planner's current model).
 */
export const DAILY_CREDIT_CEILING = 300;

type ModelPrice = {
  /** US dollars per million tokens, which is also micro-dollars per token. */
  input: number;
  output: number;
  /** Higher prices once a single prompt is longer than this many tokens. */
  longContext?: { aboveInputTokens: number; input: number; output: number };
};

export const MODEL_PRICES: Record<string, ModelPrice> = {
  'claude-haiku-5-5': {
    input: 0.1,
    output: 0.5,
    longContext: { aboveInputTokens: 100_000, input: 0.5, output: 2.5 },
  },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-opus-5-5': { input: 4, output: 20 },
  // The test-only adapter is priced like the planner's model so tests exercise real numbers.
  'fake-model': { input: 0.1, output: 0.5 },
};

export type AIFeature = 'planner.section';

export type FeatureRoute = {
  provider: 'anthropic';
  model: string;
  maxTokens: number;
  effort: 'low' | 'medium' | 'high';
};

/** Which model serves each feature (founder decision 2026-12-12: Claude Haiku 5.5). */
export const AI_FEATURE_ROUTING: Record<AIFeature, FeatureRoute> = {
  'planner.section': {
    provider: 'anthropic',
    model: 'claude-haiku-5-5',
    maxTokens: 8000,
    effort: 'medium',
  },
};

function priceFor(model: string): ModelPrice {
  const price = MODEL_PRICES[model];
  if (!price) throw new Error(`No price configured for model "${model}"`);
  return price;
}

/** Provider cost of a request in micro-dollars, rounded up. */
export function costMicrousd(model: string, inputTokens: number, outputTokens: number): number {
  const price = priceFor(model);
  const long = price.longContext;
  const rates = long && inputTokens > long.aboveInputTokens ? long : price;
  return Math.ceil(
    Math.max(0, inputTokens) * rates.input + Math.max(0, outputTokens) * rates.output,
  );
}

/** Credits for a cost: rounded up, and at least 1 for any request that ran. */
export function creditsFor(microusd: number): number {
  return Math.max(1, Math.ceil(microusd / CREDIT_MICROUSD));
}

/**
 * A conservative token count for text we send, before the provider reports the real one
 * (about 3 characters per token, plus framing). Used for reservations and cancelled requests.
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 3) + 64;
}

/** Worst-case credits for a request: its estimated input and the full output ceiling. */
export function reservationFor(model: string, inputChars: number, maxTokens: number): number {
  return creditsFor(costMicrousd(model, Math.ceil(inputChars / 3) + 64, maxTokens));
}
