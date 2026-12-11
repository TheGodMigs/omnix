import { describeLimits, formatPrice, getPublicPlans } from './plans';

describe('plan catalogue', () => {
  it('lists Free, Plus and Pro at the approved prices', async () => {
    const plans = await getPublicPlans();
    expect(plans.map((p) => [p.id, formatPrice(p)])).toEqual([
      ['free', '$0'],
      ['plus', '$7.99'],
      ['pro', '$19.99'],
    ]);
  });

  it('never gives a cheaper plan more capacity than a pricier one', async () => {
    const [free, plus, pro] = await getPublicPlans();
    const cap = (n: number | null) => n ?? Number.POSITIVE_INFINITY;
    for (const [lower, higher] of [
      [free!, plus!],
      [plus!, pro!],
    ] as const) {
      expect(higher.priceCents).toBeGreaterThan(lower.priceCents);
      expect(cap(higher.limits.projects)).toBeGreaterThanOrEqual(cap(lower.limits.projects));
      expect(higher.limits.monthlyCredits).toBeGreaterThan(lower.limits.monthlyCredits);
      expect(higher.limits.batchFiles).toBeGreaterThanOrEqual(lower.limits.batchFiles);
    }
  });
});

describe('describeLimits', () => {
  it('renders unlimited, years and single-file values readably', async () => {
    const [free, , pro] = await getPublicPlans();
    const freeRows = Object.fromEntries(
      describeLimits(free!.limits).map((r) => [r.label, r.value]),
    );
    const proRows = Object.fromEntries(describeLimits(pro!.limits).map((r) => [r.label, r.value]));
    expect(freeRows['Batch processing']).toBe('Single file');
    expect(freeRows['Activity history']).toBe('30 days');
    expect(proRows['Saved projects']).toBe('Unlimited');
    expect(proRows['Plan exports']).toBe('Markdown, PDF, DOCX');
  });
});
