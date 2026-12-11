import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';
import { createSignedInUser } from './accounts';
import { uniqueEmail } from './mailpit';

test.describe('tools for signed-in users', () => {
  test('favorites persist and tool use is recorded without file data', async ({ page }) => {
    await createSignedInUser(page, uniqueEmail('tools'));

    // Public tool links send signed-in people to the workspace version.
    await page.goto('/tools/word-counter');
    await expect(page).toHaveURL(/\/app\/tools\/word-counter$/);

    await page.getByRole('button', { name: 'Favorite' }).click();
    await expect(page.getByRole('button', { name: 'Favorited' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const recorded = page.waitForRequest(
      (r) => r.method() === 'POST' && Boolean(r.headers()['next-action']),
    );
    await page.getByLabel('Your text').fill('Private words that must never leave the device.');
    const request = await recorded;
    expect(request.postData() ?? '').not.toContain('Private words');
    expect((await request.response())?.status()).toBe(200);

    await page.goto('/app/tools');
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(axe.violations).toEqual([]);
    await expect(page.getByRole('link', { name: 'Tools', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const favorites = page.getByRole('region', { name: 'Favorites' });
    await expect(favorites.getByRole('link', { name: 'Word counter' })).toBeVisible();
    await favorites.getByRole('button', { name: 'Remove Word counter from favorites' }).click();
    await expect(
      favorites.getByRole('button', { name: 'Add Word counter to favorites' }),
    ).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(
      page.getByRole('region', { name: 'Favorites' }).getByText('No favorites yet.'),
    ).toBeVisible();
  });
});
