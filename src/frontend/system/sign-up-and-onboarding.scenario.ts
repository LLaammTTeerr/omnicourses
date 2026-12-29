import { expect, test } from './fixtures.ts';
import { fillSignUp, finishOnboarding, signOut, signUp, signUpAndOnboard, syntheticAccount } from './journeys.ts';

test('a new student signs up, answers the onboarding questions and lands on the dashboard', async ({ page }) => {
  await signUp(page, syntheticAccount());

  await expect(page).toHaveURL(/\/onboarding\?redirect=/);
  await expect(page.getByRole('heading', { name: 'Your program' })).toBeVisible();

  await finishOnboarding(page);

  await expect(page).toHaveURL('/dashboard');
  await expect(page.getByText('Saved. You can change these answers in Settings.')).toBeVisible();
});

test('a visitor is asked to consent before creating an account', async ({ page }) => {
  await fillSignUp(page, syntheticAccount());
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Tick the box to create an account.')).toBeVisible();
  await expect(page).toHaveURL('/sign-up');
});

test('a visitor is asked to lengthen a short password', async ({ page }) => {
  await signUp(page, { ...syntheticAccount(), password: 'Short' });
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL('/sign-up');
});

test('a visitor is directed to sign in when their email is already registered', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  await signUp(page, account);
  await expect(page.getByText('This email already has an account.')).toBeVisible();
});

test('a student leaves onboarding and resumes before opening the dashboard', async ({ page }) => {
  await signUp(page, syntheticAccount());
  await page.getByRole('link', { name: 'Finish later' }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Your program' })).toBeVisible();
  await finishOnboarding(page);
  await expect(page).toHaveURL('/dashboard');
});

test('a new student who leaves while the dashboard is still loading opens the page they asked for (#402)', async ({ page }) => {
  await signUp(page, syntheticAccount());
  await expect(page).toHaveURL(/\/onboarding\?redirect=/);

  await finishOnboarding(page);
  await page.goto('/settings');

  await expect(page).toHaveURL('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});
