import { expect, test } from './fixtures.ts';
import { atPath, signIn, signOut, signUpAndOnboard, syntheticAccount } from './journeys.ts';

test('a student signs in with valid credentials', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  await signIn(page, account);
  await expect(page).toHaveURL(atPath('/dashboard'));
});

test('a student sees a refusal after entering the wrong password', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  await signIn(page, { ...account, password: 'Wrong-synthetic-password' });
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');
});

test('a visitor sees the same refusal for an unknown email', async ({ page }) => {
  await signIn(page, syntheticAccount());
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');
});

test('a student signs out and is asked to sign in before opening the audit', async ({ page }) => {
  await signUpAndOnboard(page);
  await signOut(page);
  await page.goto('/audit');
  await expect(page).toHaveURL(/\/sign-in\?redirect=\/audit$/);
});

test('a student signs in with an uppercase email and returns to the requested page', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  await page.goto('/audit');
  await expect(page).toHaveURL(/\/sign-in/);
  await signIn(page, { ...account, email: account.email.toUpperCase() }, '/sign-in?redirect=/audit');
  await expect(page.getByRole('heading', { level: 1, name: 'Degree audit' })).toBeVisible();
});
