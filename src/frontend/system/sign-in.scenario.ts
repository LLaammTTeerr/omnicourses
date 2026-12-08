import type { Response } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { signIn, signOut, signUpAndOnboard, syntheticAccount } from './journeys.ts';

const WRONG_PASSWORDS_BEFORE_LOCKOUT = 10;
const SIGN_IN_RESPONSE = (response: Response) =>
  response.url().endsWith('/auth/sign-in') && response.request().method() === 'POST';

test('a student signs in with valid credentials', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  await signIn(page, account);
  await expect(page).toHaveURL('/dashboard');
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

test('a student is locked out after ten wrong passwords and the right password is refused', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill('Wrong-synthetic-password');

  for (let attempt = 0; attempt < WRONG_PASSWORDS_BEFORE_LOCKOUT; attempt += 1) {
    const reply = page.waitForResponse(SIGN_IN_RESPONSE);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    expect((await reply).status()).toBe(401);
  }
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.');

  await page.getByLabel('Password').fill(account.password);
  const locked = page.waitForResponse(SIGN_IN_RESPONSE);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  expect((await locked).status()).toBe(429);
  await expect(page.getByRole('alert')).toHaveText(
    'Too many wrong passwords, so this account is locked for up to 15 minutes. Wait, then try again.',
  );
  await expect(page).toHaveURL('/sign-in');
});
