import { PLAN_IDS } from '@/modules/billing/plans'; // the index also exports server-only code
import { TOOL_CATEGORIES, TOOLS, getTool, isToolSlug, toolsByCategory } from './registry';

describe('tool registry', () => {
  it('has unique slugs that fit the database constraint', () => {
    const slugs = TOOLS.map((t) => t.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9][a-z0-9-]{0,63}$/);
  });

  it('describes every tool fully', () => {
    for (const tool of TOOLS) {
      expect(tool.name.length).toBeGreaterThan(2);
      expect(tool.description).toMatch(/\.$/);
      expect(tool.keywords.length).toBeGreaterThan(0);
      expect(Object.keys(TOOL_CATEGORIES)).toContain(tool.category);
      expect(PLAN_IDS).toContain(tool.minPlan);
      expect(tool.processing).toBe('local');
    }
  });

  it('looks tools up safely', () => {
    expect(getTool('merge-pdf')?.name).toBe('Merge PDFs');
    expect(getTool('__proto__')).toBeUndefined();
    expect(isToolSlug('qr-code')).toBe(true);
    expect(isToolSlug('nope')).toBe(false);
    expect(isToolSlug(42)).toBe(false);
  });

  it('groups every tool exactly once', () => {
    expect(toolsByCategory().flatMap((g) => g.tools)).toHaveLength(TOOLS.length);
  });
});
