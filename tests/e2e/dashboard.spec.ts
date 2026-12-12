import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { createSignedInUser } from './accounts';
import { expect, test } from './fixtures';
import { uniqueEmail } from './mailpit';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectAccessible(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
}

/** Uses a tool so one activity event is recorded, waiting for the write to finish. */
async function useWordCounter(page: Page) {
  await page.goto('/app/tools/word-counter');
  const recorded = page.waitForResponse(
    (r) => r.request().method() === 'POST' && Boolean(r.request().headers()['next-action']),
  );
  await page.getByLabel('Your text').fill('Counting a few words.');
  expect((await recorded).status()).toBe(200);
}

test.describe('dashboard, activity and search', () => {
  test('new accounts see honest empty states', async ({ page }) => {
    await createSignedInUser(page, uniqueEmail('empty'));
    await expect(page.getByText('Star the tools you use most')).toBeVisible();
    await expect(
      page.getByText('Nothing yet. Tools you use and projects you save will show up here.'),
    ).toBeVisible();
    await expect(
      page.getByText('Save an invoice as a project and it will appear here.'),
    ).toBeVisible();
    await expect(page.getByRole('meter', { name: 'Favorites' })).toHaveAttribute(
      'aria-valuetext',
      '0 of 20',
    );
    await expectAccessible(page);

    await page.goto('/app/activity');
    await expect(page.getByText('No activity yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Clear history' })).toBeDisabled();
    await expectAccessible(page);
  });

  test('activity and favorites flow into the dashboard; history can be filtered and cleared', async ({
    page,
  }) => {
    await createSignedInUser(page, uniqueEmail('activity'));
    await useWordCounter(page);
    await page.goto('/app/tools/qr-code');
    // The star turns on immediately; wait for the save itself before leaving the page.
    const saved = page.waitForResponse(
      (r) => r.request().method() === 'POST' && Boolean(r.request().headers()['next-action']),
    );
    await page.getByRole('button', { name: 'Favorite' }).click();
    expect((await saved).status()).toBe(200);
    await expect(page.getByRole('button', { name: 'Favorited' })).toBeVisible();

    await page.goto('/app');
    await expect(
      page
        .getByRole('region', { name: 'Favorite tools' })
        .getByRole('link', { name: 'QR code generator' }),
    ).toBeVisible();
    await expect(page.getByRole('meter', { name: 'Favorites' })).toHaveAttribute(
      'aria-valuetext',
      '1 of 20',
    );
    await expect(
      page
        .getByRole('region', { name: 'Recent activity' })
        .getByRole('link', { name: 'Used Word counter' }),
    ).toBeVisible();

    await page.goto('/app/activity');
    await expect(page.getByText('Today', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Used Word counter' })).toBeVisible();
    await page.getByLabel('Period', { exact: true }).selectOption('7d');
    await page.getByLabel('Tool', { exact: true }).selectOption('word-counter');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page).toHaveURL(/tool=word-counter&range=7d/);
    await expect(page.getByRole('link', { name: 'Used Word counter' })).toBeVisible();
    await expectAccessible(page);

    // Cancel leaves history alone; confirming clears it.
    await page.getByRole('button', { name: 'Clear history' }).click();
    await expect(page.getByRole('dialog', { name: 'Clear all activity?' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('link', { name: 'Used Word counter' })).toBeVisible();
    await page.getByRole('button', { name: 'Clear history' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear history' }).click();
    await expect(
      page.getByRole('main').getByRole('status').filter({ hasText: 'cleared' }),
    ).toBeVisible();
    await page.goto('/app/activity');
    await expect(page.getByText('No activity yet.')).toBeVisible();
  });

  test('keyboard-only walkthrough with the ⌘K palette', async ({ page }) => {
    await createSignedInUser(page, uniqueEmail('keyboard'));

    // Open search from anywhere, find a tool, go there.
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox', {
      name: 'Search tools, projects, pages and actions',
    });
    await expect(search).toBeFocused();
    await expectAccessible(page);
    await page.keyboard.type('json');
    await expect(page.getByRole('option', { selected: true })).toHaveText(/JSON formatter/);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/app\/tools\/json-formatter$/);

    // Use the tool with the keyboard only.
    await page.getByLabel('JSON input').focus();
    await page.keyboard.type('{"a":1}');
    await page.keyboard.press('Tab'); // indent select
    await page.keyboard.press('Tab'); // Format
    await expect(page.getByRole('button', { name: 'Format' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('textbox', { name: 'Result', exact: true })).toHaveValue(
      '{\n  "a": 1\n}',
    );

    // Arrow through results; Escape closes without navigating.
    await page.keyboard.press('Control+k');
    await page.keyboard.type('activity');
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/json-formatter$/);
    await page.keyboard.press('Control+k');
    await page.keyboard.type('activity');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/app\/activity$/);

    // Actions run from the palette.
    await page.keyboard.press('Control+k');
    await page.keyboard.type('dark theme');
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.keyboard.press('Control+k');
    await page.keyboard.type('sign out');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/$/);
  });
});
