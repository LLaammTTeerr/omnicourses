import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { signIn, signUpAndOnboard } from './journeys.ts';

async function requestDeletion(page: Page, password: string): Promise<void> {
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('30 days');
  await dialog.getByLabel('Enter your password to confirm').fill(password);
  await dialog.getByRole('button', { name: 'Delete account', exact: true }).click();
  await expect(page.getByText(/Your account will be deleted for good after/)).toBeVisible();
}

test('a student saves their class in the account profile', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/settings');
  await page.getByLabel('Class', { exact: true }).fill('PA5 synthetic class');
  await page.getByTestId('profile-form').getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Student ID and class saved.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Class', { exact: true })).toHaveValue('PA5 synthetic class');
});

test('a student downloads the account data as JSON', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await page.goto('/settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export data' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.json$/);
  const exported = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(exported).toHaveProperty('user.email', account.email);
});

test('a student revokes a second session from settings', async ({ page, browser }) => {
  const account = await signUpAndOnboard(page);
  const other = await browser.newContext({ baseURL: new URL(page.url()).origin, storageState: await page.context().storageState() });
  try {
    const otherPage = await other.newPage();
    await signIn(otherPage, account);
    await expect(otherPage).toHaveURL('/dashboard');
    await page.goto('/settings');
    await page.getByRole('button', { name: /^Sign out Chrome|^Sign out Firefox|^Sign out Safari|^Sign out Unknown/ }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page.getByText('Device signed out.')).toBeVisible();
    await otherPage.goto('/settings');
    await expect(otherPage).toHaveURL(/\/sign-in/);
  } finally {
    await other.close();
  }
});

test('a student requests deletion and loses access during the grace period', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await page.goto('/settings');
  await requestDeletion(page, account.password);
  await page.goto('/settings');
  await expect(page).toHaveURL(/\/sign-in/);
});

test('a student signs in during the grace period to cancel deletion', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await page.goto('/settings');
  await requestDeletion(page, account.password);
  await signIn(page, account);
  await expect(page).toHaveURL('/dashboard');
  const notice = page.getByTestId('restored-account');
  await expect(notice.getByRole('status')).toContainText('Your account deletion was cancelled.');
  await expect(notice.getByText('Your previous plan share links were turned off.')).toBeVisible();
  await expect(notice.getByRole('link', { name: 'Choose a plan to share again' })).toBeVisible();
});
