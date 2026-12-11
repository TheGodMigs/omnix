import axe from 'axe-core';
import { expect } from 'vitest';

/** Fails the test with readable output if axe finds WCAG 2.2 A/AA violations. */
export async function expectNoAxeViolations(container: Element) {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    // Colour contrast needs real layout/CSS; it is covered by tokens.test.ts and E2E.
    rules: { 'color-contrast': { enabled: false } },
  });
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
  expect(summary).toEqual([]);
}
