import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';

export interface SyntheticAccount {
  displayName: string;
  email: string;
  password: string;
}

const OFFERED_PROGRAM = 'APCS';

export function syntheticAccount(): SyntheticAccount {
  return {
    displayName: 'System Test Student',
    email: `system-${randomUUID()}@example.com`,
    password: 'Synthetic-Passw0rd-PA5',
  };
}

export async function signUp(page: Page, account: SyntheticAccount): Promise<void> {
  await page.goto('/sign-up');
  await page.getByLabel('Display name').fill(account.displayName);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password').fill(account.password);
  await page.locator('#sign-up-consent').check();
  await page.getByRole('button', { name: 'Create account' }).click();
}

export async function finishOnboarding(page: Page): Promise<void> {
  const next = page.getByRole('button', { name: 'Next' });
  await page.getByTestId(`program-${OFFERED_PROGRAM}`).click();
  await next.click();
  await page.locator('[data-test^="cohort-"]').first().click();
  await next.click();
  await expect(page.getByTestId('eyebrow')).toContainText('3');
  await next.click();
  await page.getByRole('button', { name: 'Finish' }).click();
}

export async function signUpAndOnboard(page: Page): Promise<SyntheticAccount> {
  const account = syntheticAccount();
  await signUp(page, account);
  await expect(page).toHaveURL(/\/onboarding/);
  await finishOnboarding(page);
  await expect(page).toHaveURL(/\/dashboard$/);
  return account;
}
