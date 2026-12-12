import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { createSignedInUser } from './accounts';
import { addProjects, setSubscription } from './billing-db';
import { expect, test } from './fixtures';
import { uniqueEmail } from './mailpit';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectAccessible(page: Page) {
  expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
}

const currentPlan = (page: Page) => page.getByRole('region', { name: 'Your plan' });

test.describe('plans and billing', () => {
  test('a free user sees their plan and every plan with its limits', async ({ page }) => {
    await createSignedInUser(page, uniqueEmail('billing-free'));
    await expect(page.getByRole('link', { name: 'Billing' }).first()).toHaveAttribute(
      'href',
      '/app/billing',
    );
    await page.goto('/app/billing');
    await expect(page.getByRole('heading', { level: 1, name: 'Plans and billing' })).toBeVisible();
    await expect(currentPlan(page)).toContainText('Free');
    await expect(currentPlan(page)).toContainText('You’re on the free plan.');
    for (const name of ['Free', 'Plus', 'Pro']) {
      await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
    }
    await expect(page.getByRole('region', { name: 'Free', exact: true })).toContainText(
      'Current plan',
    );
    // Nobody can manage a subscription they don't have.
    await expect(page.getByRole('button', { name: 'Manage subscription' })).toHaveCount(0);
    await expectAccessible(page);

    await page.goto('/app/billing?checkout=cancelled');
    await expect(page.getByText('Checkout was cancelled. You haven’t been charged.')).toBeVisible();
  });

  test('a paid plan raises limits at once, and they fall back when it lapses', async ({ page }) => {
    const email = uniqueEmail('billing-paid');
    await createSignedInUser(page, email);
    await addProjects(email, 3);

    await page.goto('/app/projects');
    await expect(page.getByRole('button', { name: 'New invoice' })).toBeDisabled();

    // Upgrade (as the Stripe webhook records it).
    await setSubscription(email, 'plus', 'active');
    await page.goto('/app/billing');
    await expect(currentPlan(page)).toContainText('Plus');
    await expect(currentPlan(page)).toContainText('Renews on');
    await expect(page.getByRole('region', { name: 'Plus', exact: true })).toContainText(
      'Current plan',
    );
    await expectAccessible(page);

    await page.goto('/app/projects');
    await expect(page.getByRole('meter', { name: 'Saved projects' })).toHaveAttribute(
      'aria-valuetext',
      '3 of 25',
    );
    await page.getByRole('button', { name: 'New invoice' }).click();
    await expect(page).toHaveURL(/\/app\/projects\/[0-9a-f-]{36}$/);

    // Cancelled at period end: still Plus until then.
    await setSubscription(email, 'plus', 'active', { cancelAtPeriodEnd: true });
    await page.goto('/app/billing');
    await expect(currentPlan(page)).toContainText('Your Plus plan is cancelled and ends on');

    // A failed renewal: a warning, and Plus is kept during the 7-day grace period.
    await setSubscription(email, 'plus', 'past_due', { periodStartedDaysAgo: 2 });
    await page.goto('/app/billing');
    await expect(currentPlan(page).getByRole('alert')).toContainText(
      'Your last payment didn’t go through',
    );
    await expect(currentPlan(page)).toContainText('Plus');

    // After the grace period the plan drops to Free; saved work stays, new projects are refused.
    await setSubscription(email, 'plus', 'past_due', { periodStartedDaysAgo: 8 });
    await page.goto('/app/projects');
    await expect(page.getByRole('meter', { name: 'Saved projects' })).toHaveAttribute(
      'aria-valuetext',
      '4 of 3',
    );
    await expect(page.getByRole('button', { name: 'New invoice' })).toBeDisabled();
    await expect(page.getByRole('link', { name: /Seeded invoice 1/ })).toBeVisible();

    // Fully cancelled.
    await setSubscription(email, 'pro', 'canceled');
    await page.goto('/app/billing');
    await expect(currentPlan(page)).toContainText('Free');
  });

  test('the Stripe webhook rejects requests without a valid signature', async ({ request }) => {
    const unsigned = await request.post('/api/stripe/webhook', {
      data: { id: 'evt_fake', type: 'customer.subscription.updated' },
    });
    // 400 when billing is configured; 503 where it is not (CI has no Stripe account).
    expect([400, 503]).toContain(unsigned.status());

    const forged = await request.post('/api/stripe/webhook', {
      headers: { 'stripe-signature': 't=1,v1=deadbeef' },
      data: { id: 'evt_fake', type: 'customer.subscription.updated' },
    });
    expect([400, 503]).toContain(forged.status());
  });
});
