import { expect, test } from './fixtures.ts';
import { finishOnboarding, signUp, syntheticAccount } from './journeys.ts';

test('a new student signs up, answers the onboarding questions and lands on the dashboard', async ({ page }) => {
  await signUp(page, syntheticAccount());

  await expect(page).toHaveURL(/\/onboarding\?redirect=/);
  await expect(page.getByRole('heading', { name: 'Which program are you in?' })).toBeVisible();

  await finishOnboarding(page);

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Saved. You can change these answers in Settings.')).toBeVisible();
});
