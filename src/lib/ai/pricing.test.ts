import {
  AI_FEATURE_ROUTING,
  MODEL_PRICES,
  costMicrousd,
  creditsFor,
  estimateTokens,
  reservationFor,
} from './pricing';

describe('AI pricing', () => {
  it('prices Claude Haiku 5.5 at $0.10 / $0.50 per million tokens', () => {
    // 100k input = $0.01 = 10,000 micro-dollars; 1M output = $0.50.
    expect(costMicrousd('claude-haiku-5-5', 100_000, 0)).toBe(10_000);
    expect(costMicrousd('claude-haiku-5-5', 0, 1_000_000)).toBe(500_000);
  });

  it('uses the long-prompt prices above 100,000 input tokens', () => {
    expect(costMicrousd('claude-haiku-5-5', 100_001, 1000)).toBe(Math.ceil(100_001 * 0.5 + 2500));
  });

  it('rounds costs up and charges at least one credit', () => {
    expect(costMicrousd('claude-haiku-5-5', 3, 0)).toBe(1);
    expect(creditsFor(0)).toBe(1);
    expect(creditsFor(1000)).toBe(1);
    expect(creditsFor(1001)).toBe(2);
  });

  it('reserves the worst case: estimated input plus the full output ceiling', () => {
    const route = AI_FEATURE_ROUTING['planner.section'];
    const credits = reservationFor(route.model, 24_000, route.maxTokens);
    // ~8,064 input tokens ($0.0008) + 8,000 output tokens ($0.004) → 5 credits.
    expect(credits).toBe(5);
    expect(credits).toBeGreaterThanOrEqual(
      creditsFor(costMicrousd(route.model, 0, route.maxTokens)),
    );
  });

  it('keeps a typical section around one or two credits on the planner model', () => {
    const route = AI_FEATURE_ROUTING['planner.section'];
    const typical = creditsFor(costMicrousd(route.model, 3000, 2500));
    expect(typical).toBeLessThanOrEqual(2);
  });

  it('has a price for every routed model and estimates conservatively', () => {
    for (const route of Object.values(AI_FEATURE_ROUTING)) {
      expect(MODEL_PRICES[route.model]).toBeDefined();
    }
    expect(estimateTokens('x'.repeat(300))).toBe(164);
    expect(() => costMicrousd('unknown-model', 1, 1)).toThrow(/No price/);
  });
});
