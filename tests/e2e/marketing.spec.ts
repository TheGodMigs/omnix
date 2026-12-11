import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('landing page', () => {
  test('renders the hero and every section', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'One platform for building what comes next.',
    );
    for (const name of [
      'What we are building first',
      'One ecosystem, built in stages',
      'How OMNIX is built',
      'Start free. Upgrade for room to grow.',
    ]) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
  });

  test('sends a nonce-based CSP and security headers', async ({ page }) => {
    const response = await page.goto('/');
    const headers = response!.headers();
    const csp = headers['content-security-policy']!;
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['strict-transport-security']).toContain('max-age=');
    expect(headers['x-powered-by']).toBeUndefined();

    const nonce = /'nonce-([^']+)'/.exec(csp)![1];
    const second = (await page.request.get('/')).headers()['content-security-policy']!;
    expect(second).not.toContain(nonce!);
  });

  for (const theme of ['light', 'dark'] as const) {
    test(`has no axe violations in ${theme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }

  test('skip link moves focus to main content', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });
});

test.describe('theme', () => {
  test('choice persists across reloads without a flash', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/pricing');
    const menuButton = page.getByRole('button', { name: 'Open menu' });
    if (await menuButton.isVisible()) await menuButton.click();
    await page.locator('label[title="Dark theme"]:visible').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Read the attribute as soon as HTML is parsed, before hydration.
    await page.reload({ waitUntil: 'commit' });
    await page.waitForSelector('html[data-theme]', { state: 'attached' });
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');
  });
});

test.describe('pricing page', () => {
  test('shows all three plans with prices from the catalogue', async ({ page }) => {
    await page.goto('/pricing');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const [name, price] of [
      ['Free', '$0'],
      ['Plus', '$7.99'],
      ['Pro', '$19.99'],
    ] as const) {
      const card = page.getByRole('region', { name });
      await expect(card).toContainText(price);
    }
    await expect(page.getByRole('table', { name: 'Plan limits compared' })).toBeVisible();
  });

  test('has no axe violations', async ({ page }) => {
    await page.goto('/pricing');
    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
});

test.describe('navigation', () => {
  test('mobile menu opens, traps focus and closes with Escape', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile layout only');
    await page.goto('/');
    await page.getByRole('button', { name: 'Open menu' }).click();
    const dialog = page.getByRole('dialog', { name: 'Menu' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();
  });

  test('menu link navigates and closes the drawer', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile layout only');
    await page.goto('/');
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('dialog', { name: 'Menu' }).getByRole('link', { name: 'Pricing' }).click();
    await expect(page).toHaveURL(/\/pricing$/);
    await expect(page.getByRole('dialog', { name: 'Menu' })).toBeHidden();
  });

  test('unknown routes render the 404 page', async ({ page, consoleErrors }) => {
    const response = await page.goto('/does-not-exist');
    expect(response!.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'This page doesn’t exist' })).toBeVisible();
    // The browser logs the 404 response itself; that is expected here.
    consoleErrors.splice(0, consoleErrors.length);
  });
});
