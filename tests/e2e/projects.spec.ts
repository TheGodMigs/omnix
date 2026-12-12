import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { createSignedInUser } from './accounts';
import { expect, test } from './fixtures';
import { uniqueEmail } from './mailpit';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectAccessible(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
}

const saved = (page: Page) =>
  expect(
    page.getByRole('main').getByRole('status').filter({ hasText: 'All changes saved' }),
  ).toBeVisible();

/** Starts a blank invoice from the projects page and waits for its editor. */
async function newInvoice(page: Page) {
  await page.goto('/app/projects');
  await page.getByRole('button', { name: 'New invoice' }).click();
  await expect(page).toHaveURL(/\/app\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Untitled invoice' })).toBeVisible();
}

test.describe('saved projects', () => {
  test('an invoice is saved as a project, autosaves, and can be renamed, copied, archived, exported and deleted', async ({
    page,
  }) => {
    await createSignedInUser(page, uniqueEmail('projects'));

    // Save from the invoice tool.
    await page.goto('/app/tools/invoice-generator');
    await page.getByRole('textbox', { name: 'Invoice number' }).fill('INV-42');
    await page.getByRole('textbox', { name: 'Name or business' }).nth(1).fill('Acme Ltd');
    await page.getByRole('button', { name: 'Save as project' }).click();
    await expect(page).toHaveURL(/\/app\/projects\/[0-9a-f-]{36}$/);
    const projectUrl = page.url();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Invoice INV-42 · Acme Ltd' }),
    ).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Invoice number' })).toHaveValue('INV-42');
    await expectAccessible(page);

    // Autosave survives a reload.
    await page.getByRole('textbox', { name: 'Notes (optional)' }).fill('Thanks for your business.');
    await saved(page);
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Notes (optional)' })).toHaveValue(
      'Thanks for your business.',
    );

    // Rename, then keep editing: autosave must not report a conflict with itself.
    await page.getByRole('button', { name: 'Rename' }).click();
    await page.getByRole('textbox', { name: 'Project name' }).fill('Acme — April');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Acme — April' })).toBeVisible();
    await page.getByRole('textbox', { name: 'Tax rate (%)' }).fill('10');
    await saved(page);

    // Export JSON.
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('acme-april.json');
    const exported = JSON.parse(await readFile(await file.path(), 'utf8'));
    expect(exported).toMatchObject({
      format: 'omnix.project',
      type: 'invoice',
      title: 'Acme — April',
      data: { number: 'INV-42', taxRate: '10', notes: 'Thanks for your business.' },
    });

    // Duplicate opens the copy.
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Copy of Acme — April' }),
    ).toBeVisible();
    expect(page.url()).not.toBe(projectUrl);

    // Archive the copy: it moves to the Archived view.
    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByRole('button', { name: 'Restore' })).toBeVisible();
    await page.goto('/app/projects');
    await expect(page.getByRole('link', { name: /Acme — April/ })).toHaveCount(1);
    await expectAccessible(page);
    await page.getByRole('link', { name: 'Archived' }).click();
    await expect(page.getByRole('link', { name: /Copy of Acme — April/ })).toBeVisible();

    // Search finds the active project, not the archived copy.
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox').fill('acme apr');
    await expect(page.getByRole('option', { name: /^Acme — April/ })).toBeVisible();
    await expect(page.getByRole('option', { name: /Copy of/ })).toHaveCount(0);
    await page.keyboard.press('Escape');

    // History and dashboard show the project.
    await page.goto('/app/activity');
    await expect(page.getByRole('link', { name: 'Created Acme — April' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edited Acme — April' })).toBeVisible();
    await page.goto('/app');
    await expect(
      page
        .getByRole('region', { name: 'Recent projects' })
        .getByRole('link', { name: /Acme — April/ }),
    ).toBeVisible();
    await expect(page.getByRole('meter', { name: 'Saved projects' })).toHaveAttribute(
      'aria-valuetext',
      '2 of 3',
    );

    // Delete asks first.
    await page.goto(projectUrl);
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(projectUrl);
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Delete project' }).click();
    await expect(page).toHaveURL(/\/app\/projects\?notice=deleted$/);
    await expect(page.getByText('The project was deleted.')).toBeVisible();
    await page.goto('/app/activity');
    await expect(page.getByText('Created a project that has since been deleted')).toBeVisible();
  });

  test('the Free plan stops at 3 projects and offers an upgrade path', async ({ page }) => {
    await createSignedInUser(page, uniqueEmail('limit'));
    for (let i = 0; i < 3; i += 1) await newInvoice(page);

    // Duplicating would make a 4th.
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'You’ve used all 3 saved projects',
    );
    await expect(page.getByRole('link', { name: 'Compare plans' })).toHaveAttribute(
      'href',
      '/app/billing',
    );

    await page.goto('/app/projects');
    await expect(page.getByRole('meter', { name: 'Saved projects' })).toHaveAttribute(
      'aria-valuetext',
      '3 of 3',
    );
    await expect(page.getByRole('button', { name: 'New invoice' })).toBeDisabled();
    await expect(page.getByRole('main').getByRole('link', { name: 'Compare plans' })).toBeVisible();

    // Saving from the tool is refused by the server too.
    await page.goto('/app/tools/invoice-generator');
    await page.getByRole('button', { name: 'Save as project' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText(
      'You’ve used all 3 saved projects',
    );
  });

  test('edits from another tab are never overwritten', async ({ page, context }) => {
    await createSignedInUser(page, uniqueEmail('conflict'));
    await newInvoice(page);
    const other = await context.newPage();
    await other.goto(page.url());

    await page.getByRole('textbox', { name: 'Notes (optional)' }).fill('From the first tab');
    await saved(page);
    await other.getByRole('textbox', { name: 'Notes (optional)' }).fill('From the second tab');
    await expect(other.getByRole('main').getByRole('alert')).toContainText(
      'changed in another tab or on another device',
    );

    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Notes (optional)' })).toHaveValue(
      'From the first tab',
    );
    await other.close();
  });

  test('another user’s project is not found', async ({ page, browser }) => {
    await createSignedInUser(page, uniqueEmail('owner'));
    await newInvoice(page);
    const url = page.url();

    const stranger = await browser.newContext();
    const strangerPage = await stranger.newPage();
    await createSignedInUser(strangerPage, uniqueEmail('stranger'));
    const response = await strangerPage.goto(url);
    expect(response?.status()).toBe(404);
    await stranger.close();
  });
});
