import type { Page } from '@playwright/test';
import { expect } from './fixtures';
import { getEmailLink } from './mailpit';

export const PASSWORD = 'omnix-test-pass-1';

/**
 * Each test signs up as its own client. The app rate-limits sign-ups per IP (10/hour),
 * which the whole suite would exceed from one address. Addresses come from TEST-NET-3
 * (203.0.113.0/24, reserved for documentation). Deployed on Vercel, the platform sets
 * x-forwarded-for itself, so clients cannot choose it there.
 */
async function actAsNewClient(page: Page) {
  const ip = `203.0.113.${1 + Math.floor(Math.random() * 254)}`;
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': ip });
}

export async function signUp(page: Page, email: string, name = '') {
  await actAsNewClient(page);
  await page.goto('/sign-up');
  if (name) await page.getByLabel('Name (optional)').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/check-email\?kind=signup$/);
}

export async function confirmEmail(page: Page, email: string) {
  await page.goto(await getEmailLink(email, 'Confirm your OMNIX account'));
  await page.getByRole('button', { name: 'Confirm email and continue' }).click();
  await expect(page).toHaveURL(/\/app$/);
}

export async function signIn(page: Page, email: string, password = PASSWORD, path = '/sign-in') {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Signs up and confirms a new account; leaves the page signed in on the dashboard. */
export async function createSignedInUser(page: Page, email: string, name = '') {
  await signUp(page, email, name);
  await confirmEmail(page, email);
}
