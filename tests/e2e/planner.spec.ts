import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { createSignedInUser } from './accounts';
import { setSubscription } from './billing-db';
import { expect, test } from './fixtures';
import { uniqueEmail } from './mailpit';

/*
 * The E2E server runs with OMNIX_AI_FAKE=1 against the local stack, so sections are written
 * by the test-only fake adapter (it says so in its text) and no AI provider is called.
 */

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const FAKE_TEXT = 'Test output from the local fake AI adapter';

const section = (page: Page, name: string) => page.getByRole('article', { name, exact: true });
const meter = (page: Page) => page.getByRole('meter', { name: 'AI allowance used' });

async function newPlan(page: Page, idea: string) {
  await page.goto('/app/projects');
  await page.getByRole('button', { name: 'New business plan' }).click();
  await expect(page).toHaveURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Untitled business plan' }),
  ).toBeVisible();
  if (idea) {
    await page.getByLabel('The idea').fill(idea);
    await expect(page.getByText('All changes saved').first()).toBeVisible();
  }
  return page.url().split('/').at(-1)!;
}

test.describe('AI business planner', () => {
  test('writes a full plan, keeps edits and locks, and exports Markdown', async ({ page }) => {
    test.slow();
    await createSignedInUser(page, uniqueEmail('planner'));
    await newPlan(page, '');

    // Nothing can be written before the idea is described.
    await expect(
      page.getByText('Describe your idea above to start writing sections.'),
    ).toBeVisible();
    await expect(
      section(page, 'Market').getByRole('button', { name: 'Write with AI' }),
    ).toBeDisabled();
    await expect(page.getByText(/drafted by Claude, an AI model from Anthropic/)).toBeVisible();

    await page.getByLabel('The idea').fill('A mobile dog-grooming van for busy owners');
    await page.getByLabel('Customer').fill('Dog owners in the suburbs');
    await expect(page.getByText('All changes saved').first()).toBeVisible();
    await expect(meter(page)).toHaveAttribute('aria-valuenow', '0');

    // One section, streamed in.
    await section(page, 'Market').getByRole('button', { name: 'Write with AI' }).click();
    await expect(section(page, 'Market')).toContainText(`${FAKE_TEXT} for the Market section`);
    await expect(section(page, 'Market').getByText('AI draft')).toBeVisible();
    await expect(meter(page)).toHaveAttribute('aria-valuenow', '1');

    // The rest in one go.
    await page.getByRole('button', { name: 'Write all empty sections (9)' }).click();
    await expect(section(page, '30/60/90-day plan')).toContainText(FAKE_TEXT, { timeout: 30_000 });
    await expect(page.getByRole('button', { name: /Write all empty sections/ })).toBeDisabled();
    await expect(meter(page)).toHaveAttribute('aria-valuenow', '10');

    // A hand edit, then a lock: both survive a reload, and a locked section can't be rewritten.
    const risks = section(page, 'Risks');
    await risks.getByRole('button', { name: 'Edit' }).click();
    await risks.getByLabel('Risks text (Markdown)').fill('- **Weather** can cancel appointments');
    await risks.getByRole('button', { name: 'Save section' }).click();
    await expect(risks.getByText('Edited')).toBeVisible();
    await risks.getByRole('button', { name: 'Lock' }).click();
    await expect(risks.getByText('Locked')).toBeVisible();

    await page.reload();
    await expect(section(page, 'Risks')).toContainText('Weather can cancel appointments');
    await expect(section(page, 'Risks').getByText('Locked')).toBeVisible();
    await expect(section(page, 'Risks').getByRole('button', { name: /with AI/ })).toHaveCount(0);
    await expect(section(page, 'Executive summary')).toContainText(FAKE_TEXT);
    await expect(meter(page)).toHaveAttribute('aria-valuenow', '10');

    // Free plans export Markdown only.
    await expect(page.getByRole('button', { name: /Download PDF/ })).toHaveCount(0);
    await expect(page.getByText('PDF and Word export come with Pro.')).toBeVisible();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Markdown' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('untitled-business-plan.md');
    const markdown = await readFile((await download.path())!, 'utf8');
    expect(markdown).toMatch(/^# Untitled business plan\n/);
    expect(markdown).toContain('not legal, tax or financial advice');
    expect(markdown).toContain('## Risks\n\n- **Weather** can cancel appointments');

    expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);

    // History records the writing (not the text).
    await page.goto('/app/activity');
    await expect(
      page.getByText('Wrote a section with AI in Untitled business plan').first(),
    ).toBeVisible();
  });

  test('a failed request is refunded and leaves the section unchanged', async ({ page }) => {
    await createSignedInUser(page, uniqueEmail('planner-fail'));
    // The fake adapter fails part-way when it sees this marker.
    await newPlan(page, 'A business that breaks [fake:fail]');
    await section(page, 'Competition').getByRole('button', { name: 'Write with AI' }).click();
    await expect(section(page, 'Competition').getByRole('alert')).toContainText(
      'The AI service didn’t respond. You weren’t charged.',
    );
    await expect(section(page, 'Competition')).toContainText('Not written yet.');
    await page.reload();
    await expect(meter(page)).toHaveAttribute('aria-valuenow', '0');
  });

  test('Pro exports PDF and Word; other plans are refused on the server', async ({ page }) => {
    const email = uniqueEmail('planner-pro');
    await createSignedInUser(page, email);
    const id = await newPlan(page, 'A tutoring marketplace');
    await section(page, 'Operations').getByRole('button', { name: 'Write with AI' }).click();
    await expect(section(page, 'Operations')).toContainText(FAKE_TEXT);

    // Free: the server refuses, whatever the page shows.
    const refused = await page.request.get(`/api/planner/${id}/export?format=pdf`);
    expect(refused.status()).toBe(403);

    await setSubscription(email, 'pro', 'active');
    await page.reload();
    for (const [label, extension, magic] of [
      ['Download PDF', 'pdf', '%PDF-'],
      ['Download Word (DOCX)', 'docx', 'PK'],
    ] as const) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: label }).click(),
      ]);
      expect(download.suggestedFilename()).toBe(`untitled-business-plan.${extension}`);
      const bytes = await readFile((await download.path())!);
      expect(bytes.subarray(0, magic.length).toString('latin1')).toBe(magic);
    }
  });

  test('nobody can write or export someone else’s plan', async ({ page, browser }) => {
    await createSignedInUser(page, uniqueEmail('planner-owner'));
    const id = await newPlan(page, 'A private idea');
    const origin = new URL(page.url()).origin;

    // A request from another site is refused before anything runs.
    const crossSite = await page.request.post('/api/ai/planner', {
      headers: { origin: 'https://evil.example' },
      data: { projectId: id, section: 'market' },
    });
    expect(crossSite.status()).toBe(403);

    const other = await browser.newPage();
    try {
      await createSignedInUser(other, uniqueEmail('planner-other'));
      const write = await other.request.post('/api/ai/planner', {
        headers: { origin },
        data: { projectId: id, section: 'market' },
      });
      expect(write.status()).toBe(404);
      expect(await write.text()).toContain('"code":"not_found"');
      expect((await other.request.get(`/api/planner/${id}/export?format=markdown`)).status()).toBe(
        404,
      );
      await other.goto(`/app/projects/${id}`);
      await expect(other.getByRole('heading', { name: 'A private idea' })).toHaveCount(0);
    } finally {
      await other.close();
    }
  });
});
