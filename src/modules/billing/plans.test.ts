import { describeLimits, formatPrice, planRowSchema } from './plans';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'pro',
  name: 'Pro',
  tagline: 'For founders.',
  price_cents: 1999,
  currency: 'usd',
  limits: {
    projects: null,
    monthly_credits: 2000,
    history_days: null,
    favorites: null,
    batch_files: 100,
    exports: ['markdown', 'pdf', 'docx'],
    support: 'priority-email',
  },
  ...overrides,
});

describe('planRowSchema', () => {
  it('maps a database row to the app Plan shape', () => {
    const plan = planRowSchema.parse(row());
    expect(plan.priceCents).toBe(1999);
    expect(plan.limits.monthlyCredits).toBe(2000);
    expect(plan.limits.projects).toBeNull();
  });

  it('rejects unknown plan ids and malformed limits', () => {
    expect(() => planRowSchema.parse(row({ id: 'enterprise' }))).toThrow();
    expect(() => planRowSchema.parse(row({ limits: { projects: -1 } }))).toThrow();
  });
});

describe('formatPrice', () => {
  it('drops cents for whole amounts', () => {
    expect(formatPrice({ priceCents: 0, currency: 'usd' })).toBe('$0');
    expect(formatPrice({ priceCents: 799, currency: 'usd' })).toBe('$7.99');
    expect(formatPrice({ priceCents: 2000, currency: 'usd' })).toBe('$20');
  });
});

describe('describeLimits', () => {
  it('renders unlimited, years and single-file values readably', () => {
    const pro = Object.fromEntries(
      describeLimits(planRowSchema.parse(row()).limits).map((r) => [r.label, r.value]),
    );
    expect(pro['Saved projects']).toBe('Unlimited');
    expect(pro['Plan exports']).toBe('Markdown, PDF, DOCX');

    const free = planRowSchema.parse(
      row({
        id: 'free',
        price_cents: 0,
        limits: { ...row().limits, projects: 3, history_days: 30, batch_files: 1 },
      }),
    );
    const freeRows = Object.fromEntries(describeLimits(free.limits).map((r) => [r.label, r.value]));
    expect(freeRows['Batch processing']).toBe('Single file');
    expect(freeRows['Activity history']).toBe('30 days');
  });
});
