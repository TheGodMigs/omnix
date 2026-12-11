import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { getEmailLink, uniqueEmail } from './mailpit';

const PASSWORD = 'omnix-test-pass-1';
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function signUp(page: Page, email: string, name = '') {
  await page.goto('/sign-up');
  if (name) await page.getByLabel('Name (optional)').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/check-email\?kind=signup$/);
}

async function confirmEmail(page: Page, email: string) {
  await page.goto(await getEmailLink(email, 'Confirm your OMNIX account'));
  await page.getByRole('button', { name: 'Confirm email and continue' }).click();
  await expect(page).toHaveURL(/\/app$/);
}

async function signIn(page: Page, email: string, password = PASSWORD, path = '/sign-in') {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.describe('authentication', () => {
  test('signed-out visitors are sent to sign in, keeping their destination', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fapp$/);
    await page.goto('/reset-password');
    await expect(page).toHaveURL(/\/sign-in\?next=%2Freset-password$/);
  });

  test('sign up, confirm email, reach the dashboard, sign out', async ({ page }) => {
    const email = uniqueEmail('signup');
    await signUp(page, email, 'Ada');
    await confirmEmail(page, email);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome, Ada');
    await expect(page.getByText(email).first()).toBeVisible();
    const csp = (await page.request.get('/app')).headers()['content-security-policy'];
    expect(csp).toContain("'strict-dynamic'");

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto('/app');
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test('unconfirmed accounts cannot sign in', async ({ page }) => {
    const email = uniqueEmail('unconfirmed');
    await signUp(page, email);
    await signIn(page, email);
    await expect(page.locator('form').getByRole('alert')).toContainText('Confirm your email first');
  });

  test('wrong password is rejected; next cannot redirect off-site', async ({ page }) => {
    const email = uniqueEmail('signin');
    await signUp(page, email);
    await confirmEmail(page, email);
    await page.getByRole('button', { name: 'Sign out' }).click();

    await signIn(page, email, 'wrong-password-1');
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'That email and password don’t match.',
    );
    await expect(page.getByLabel('Email')).toHaveValue(email);

    await signIn(page, email, PASSWORD, '/sign-in?next=//evil.example/steal');
    await expect(page).toHaveURL('http://localhost:3100/app');
  });

  test('password reset by email link', async ({ page }) => {
    const email = uniqueEmail('reset');
    const newPassword = 'brand-new-pass-2';
    await signUp(page, email);
    await confirmEmail(page, email);
    await page.getByRole('button', { name: 'Sign out' }).click();

    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page).toHaveURL(/\/check-email\?kind=reset$/);

    await page.goto(await getEmailLink(email, 'Reset your OMNIX password'));
    await page.getByRole('button', { name: 'Continue to choose a password' }).click();
    await expect(page).toHaveURL(/\/reset-password$/);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: 'Save new password' }).click();
    await expect(page.getByRole('status')).toHaveText('Your password has been updated.');

    await page.getByRole('button', { name: 'Sign out' }).click();
    await signIn(page, email, newPassword);
    await expect(page).toHaveURL(/\/app$/);
  });

  test('reset requests look the same for unknown emails', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(uniqueEmail('nobody'));
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page).toHaveURL(/\/check-email\?kind=reset$/);
  });

  test('sign-up shows inline validation errors', async ({ page }) => {
    await page.goto('/sign-up');
    await page.getByLabel('Email').fill('not-an-email');
    await page.getByLabel('Password').fill('short');
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(page.getByText('Use at least 10 characters.')).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveValue('not-an-email');
  });

  test('tampered email links are rejected without using a token', async ({ page }) => {
    await page.goto('/auth/confirm?token_hash=x&type=magic');
    await expect(page.getByRole('heading', { name: 'This link isn’t valid' })).toBeVisible();
  });

  for (const path of ['/sign-in', '/sign-up', '/forgot-password']) {
    test(`${path} has no axe violations`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
    });
  }
});
