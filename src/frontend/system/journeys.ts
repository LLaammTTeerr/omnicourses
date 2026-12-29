import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { expect } from './fixtures.ts';

export interface SyntheticAccount {
  displayName: string;
  email: string;
  password: string;
}

const OFFERED_PROGRAM = 'APCS';
const SEEDED_COHORT = 2024;

export function syntheticAccount(): SyntheticAccount {
  return {
    displayName: 'System Test Student',
    email: `system-${randomUUID()}@example.com`,
    password: 'Synthetic-Passw0rd-PA5',
  };
}

export async function fillSignUp(page: Page, account: SyntheticAccount): Promise<void> {
  await page.goto('/sign-up');
  await page.getByLabel('Display name').fill(account.displayName);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
}

export async function signUp(page: Page, account: SyntheticAccount): Promise<void> {
  await fillSignUp(page, account);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
}

export async function finishOnboarding(page: Page): Promise<void> {
  const next = page.getByRole('button', { name: 'Next' });
  await page.getByTestId(`program-${OFFERED_PROGRAM}`).click();
  await next.click();
  await page.getByTestId(`cohort-${SEEDED_COHORT}`).click();
  await next.click();
  await expect(page.getByTestId('eyebrow')).toContainText('3');
  await next.click();
  await page.getByRole('button', { name: 'Finish' }).click();
}

export async function signUpAndOnboard(page: Page, account = syntheticAccount()): Promise<SyntheticAccount> {
  await signUp(page, account);
  await expect(page).toHaveURL(/\/onboarding/);
  await finishOnboarding(page);
  await expect(page).toHaveURL('/dashboard');
  return account;
}

export async function signIn(page: Page, account: SyntheticAccount, path = '/sign-in'): Promise<void> {
  await page.goto(path);
  await page.getByLabel('Email').fill(account.email);
  await page.getByLabel('Password', { exact: true }).fill(account.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

export async function signOut(page: Page): Promise<void> {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByText('Signed out.', { exact: true })).toBeVisible();
}

export function degreeAuditLink(page: Page): Locator {
  const inSidebar = page.getByRole('link', { name: 'Degree audit', exact: true });
  const inPhoneTabBar = page.getByRole('link', { name: 'Audit', exact: true });
  return inSidebar.or(inPhoneTabBar);
}

export const PASSED_COURSE = '2024-1\tCS251\tSynthetic programming course\t4\t8.7';

export async function editSavedTranscript(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Update transcript' }).click();
}

export async function previewTranscript(page: Page, text: string): Promise<void> {
  await page.goto('/transcript');
  const update = page.getByRole('button', { name: 'Update transcript' });
  const paste = page.getByRole('button', { name: 'Paste grades table' });
  await expect(update.or(paste)).toBeVisible();
  if (await update.isVisible()) await update.click();
  await paste.click();
  await page.getByLabel('Grades table text').fill(text);
}

export async function saveTranscript(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Save transcript' }).click();
  await expect(page.getByTestId('summary')).toContainText('no changes');
}

export async function importTranscript(page: Page, text = PASSED_COURSE): Promise<void> {
  await previewTranscript(page, text);
  await page.getByTestId('paste-append').click();
  await saveTranscript(page);
}

export async function openPlan(page: Page): Promise<void> {
  await page.goto('/plans');
  await expect(page.getByRole('heading', { name: 'Default plan', exact: true })).toBeVisible();
}

export async function settle(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ends = (animation: Animation) => animation.effect?.getComputedTiming().endTime !== Infinity;
    const isRendered = (animation: Animation) => {
      const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
      return target === null || target.checkVisibility();
    };
    return Promise.all(
      document
        .getAnimations()
        .filter((animation) => ends(animation) && isRendered(animation))
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
}

async function openPanel(page: Page, toggle: 'courses-toggle' | 'issues-toggle', panel: 'tray' | 'issues-panel'): Promise<void> {
  if (!(await page.getByTestId(panel).isVisible())) await page.getByTestId(toggle).click();
  await expect(page.getByTestId(panel)).toBeVisible();
}

export const openCourses = (page: Page): Promise<void> => openPanel(page, 'courses-toggle', 'tray');
export const openPlanCheck = (page: Page): Promise<void> => openPanel(page, 'issues-toggle', 'issues-panel');

export async function closeSheet(page: Page): Promise<void> {
  const sheet = page.locator('dialog[open]');
  if (!(await sheet.count())) return;
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
}

export async function csvHeader(page: Page): Promise<string> {
  const href = (await page.getByTestId('import-template').getAttribute('href'))!;
  return decodeURIComponent(href.slice(href.indexOf(',') + 1)).split('\r\n')[0]!;
}

export async function addCourse(page: Page, code: string): Promise<void> {
  await openCourses(page);
  const saving = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/placements'));
  await page.getByTestId(`add-${code}`).click();
  expect((await saving).ok()).toBe(true);
  await closeSheet(page);
  await expect(page.getByTestId(`tile-${code}`)).toBeVisible();
}

export async function sharePlan(page: Page): Promise<string> {
  await page.getByTestId('share-plan').click();
  await page.getByTestId('create-share-link').click();
  const url = page.getByTestId('share-url');
  await expect(url).toHaveValue(/\/shared\//);
  return url.inputValue();
}
