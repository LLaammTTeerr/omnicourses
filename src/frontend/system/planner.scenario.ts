import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { addCourse, closeSheet, openCourses, openPlan, openPlanCheck, settle, signUpAndOnboard } from './journeys.ts';

const missingPrerequisite = (page: Page) => page.getByTestId('issue-block').filter({ hasText: 'Prerequisite missing' }).getByTestId('issue-violation');

test.beforeEach(async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
});

test('a student gets one default plan on their first visit', async ({ page }) => {
  const editor = page.url();
  await page.goto('/plans');
  await expect(page).toHaveURL(editor);
  await page.getByTestId('back-to-list').click();
  await expect(page.getByTestId('plan')).toHaveCount(1);
  await expect(page.getByTestId('plan')).toContainText('Default plan');
});

test('a student adds two courses and sees both after reopening the plan', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (error) => pageErrors.push(error));
  await addCourse(page, 'CS251');
  await addCourse(page, 'CS252');
  await expect(page.getByTestId('save-error')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('tile-CS251')).toBeVisible();
  await expect(page.getByTestId('tile-CS252')).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('a student moves a course into a later term', async ({ page }) => {
  await addCourse(page, 'CS251');
  const rows = page.getByRole('list', { name: 'Terms' }).getByTestId(/^term-\d/);
  const tile = page.getByTestId('tile-CS251');
  const origin = await rows.filter({ has: tile }).getAttribute('data-test');
  expect(origin).toBeTruthy();
  await page.getByTestId('add-row').click();
  await tile.focus();
  await tile.getByRole('button', { name: /Move.*term after/i }).click();
  await expect(page.getByTestId(origin!).getByTestId('tile-CS251')).toHaveCount(0);
  await expect(rows.last().getByTestId('tile-CS251')).toBeVisible();
});

test('a student restores a removed course with undo', async ({ page }) => {
  await addCourse(page, 'CS251');
  const tile = page.getByTestId('tile-CS251');
  await tile.press('Delete');
  await expect(tile).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(tile).toBeVisible();
});

test('a student sees the missing capstone prerequisite on their plan', async ({ page }) => {
  await addCourse(page, 'CS470');
  await openPlanCheck(page);
  await expect(missingPrerequisite(page)).toBeVisible();
  await expect(missingPrerequisite(page)).toContainText('CS469');
});

test('a student locks a plan to avoid making accidental edits', async ({ page }) => {
  await addCourse(page, 'CS251');
  await page.getByTestId('lock').click();
  await expect(page.getByTestId('locked-note')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByTestId('lock').click();
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
});

test('a student previews a term move with the keyboard and cancels it', async ({ page }) => {
  await addCourse(page, 'CS251');
  await page.getByTestId('add-row').click();
  const tile = page.getByTestId('tile-CS251');
  const termBefore = await tile.getAttribute('aria-label');
  const preview = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/issues/drops'));
  await tile.press('Space');
  await tile.press('ArrowDown');
  expect((await preview).ok()).toBe(true);
  await tile.press('Escape');
  await expect(page.getByTestId('announcer')).toContainText(/cancel/i);
  await expect(tile).toHaveAttribute('aria-label', termBefore!);
});

test('a student sees a keyboard drop’s result before its save answers, and the save’s check agrees (#248)', async ({ page }) => {
  await addCourse(page, 'CS251');
  await page.getByTestId('add-row').click();
  const tile = page.getByTestId('tile-CS251');
  const origin = await page.getByRole('list', { name: 'Terms' }).getByTestId(/^term-\d/).filter({ has: tile }).getAttribute('data-test');
  const unknowns = page.getByTestId('unknowns');
  await openPlanCheck(page);
  const before = await unknowns.textContent();
  await closeSheet(page);
  let answerSave!: () => void;
  const saveHeld = new Promise<void>((resolve) => (answerSave = resolve));
  await page.route('**/api/plans/*/placements', async (route) => {
    await saveHeld;
    await route.continue();
  }, { times: 1 });
  const preview = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/issues/drops'));
  await tile.press('Space');
  await tile.press('ArrowDown');
  expect((await preview).ok()).toBe(true);
  await expect(page.locator('.drop-target')).not.toHaveClass(/checking/);
  const saving = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/placements'));
  await tile.press('Enter');
  await expect(page.getByTestId(origin!).getByTestId('tile-CS251')).toHaveCount(0);
  await openPlanCheck(page);
  await expect(page.getByTestId('issues-panel')).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByTestId('issue-block').first()).toBeVisible();
  await expect(page.getByTestId('checking')).toHaveCount(0);
  await expect(page.getByTestId('issues-preview')).toHaveCount(0);
  await expect(unknowns).not.toHaveText(before!);
  const drawn = await unknowns.textContent();
  answerSave();
  expect((await saving).ok()).toBe(true);
  await expect(unknowns).toHaveText(drawn!);
});

test('a student adds an elective placeholder and sees it after reopening the plan', async ({ page }) => {
  const saving = page.waitForResponse((response) => response.request().method() === 'PUT' && response.url().endsWith('/placements'));
  await openCourses(page);
  await page.getByTestId('add-slot').first().click();
  expect((await saving).ok()).toBe(true);
  await page.reload();
  await expect(page.getByTestId('tile-slot')).toBeVisible();
});

test('a student drags a placed course to another term and drops it in the removal bin', async ({ page }) => {
  await addCourse(page, 'CS251');
  await page.getByTestId('add-row').click();
  const tile = page.getByTestId('tile-CS251');
  const lastTerm = page.getByRole('list', { name: 'Terms' }).getByTestId(/^term-\d/).last();
  await tile.hover();
  await page.mouse.down();
  await lastTerm.hover();
  await expect(page.getByTestId('drop-bin')).toBeVisible();
  await page.mouse.up();
  await expect(lastTerm.getByTestId('tile-CS251')).toBeVisible();
  await tile.hover();
  await page.mouse.down();
  await lastTerm.getByRole('heading').hover();
  await page.getByTestId('drop-bin').hover();
  await page.mouse.up();
  await expect(tile).toHaveCount(0);
});

test('a student cancels an active pointer drag without moving the course', async ({ page }) => {
  await addCourse(page, 'CS251');
  await page.getByTestId('add-row').click();
  const tile = page.getByTestId('tile-CS251');
  const originalTerm = await tile.getAttribute('aria-label');
  await tile.hover();
  await page.mouse.down();
  await page.getByRole('list', { name: 'Terms' }).getByTestId(/^term-\d/).last().hover();
  await expect(page.getByTestId('drop-bin')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.getByTestId('drop-bin')).toHaveCount(0);
  await expect(tile).toHaveAttribute('aria-label', originalTerm!);
});

test('a student can retry adding a course after a failed save rolls it back', async ({ page }) => {
  await page.route('**/api/plans/*/placements', (route) => route.abort(), { times: 1 });
  await openCourses(page);
  await page.getByTestId('add-CS251').click();
  await closeSheet(page);
  await expect(page.getByTestId('save-error')).toBeVisible();
  await expect(page.getByTestId('tile-CS251')).toHaveCount(0);
  await addCourse(page, 'CS251');
  await expect(page.getByTestId('save-error')).toHaveCount(0);
});

test('a student opens the plan check and jumps from a prerequisite issue to its course', async ({ page, isMobile }) => {
  await addCourse(page, 'CS470');
  const toggle = page.getByTestId('issues-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-expanded', isMobile ? 'false' : 'true');
  await settle(page);
  await openPlanCheck(page);
  const issue = missingPrerequisite(page);
  await issue.getByTestId('go-to').click();
  await expect(page.getByTestId('tile-CS470')).toBeFocused();
  await openPlanCheck(page);
  await page.getByTestId('unknowns').getByText(/^No data yet \(/).first().click();
  await expect(page.getByTestId('unknowns')).toHaveAttribute('open', '');
});

test('a student creates a plan from the editor tabs and switches back to their original plan', async ({ page }) => {
  const tabs = page.getByTestId('plan-tabs');
  const showTabs = async () => {
    if (!(await tabs.isVisible())) await page.getByTestId('plan-switch').click();
  };
  await showTabs();
  await tabs.getByTestId('new-plan').click();
  await page.getByLabel('Plan name').fill('Synthetic tab plan');
  await page.getByRole('dialog').getByRole('button', { name: /Create/ }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic tab plan' })).toBeVisible();
  await showTabs();
  await tabs.getByRole('link', { name: 'Default plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Default plan' })).toBeVisible();
  await showTabs();
  await tabs.getByRole('link', { name: 'Synthetic tab plan', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic tab plan' })).toBeVisible();
  await showTabs();
  await tabs.getByTestId('delete-plan').click();
  await page.getByRole('alertdialog').getByRole('button', { name: /Delete/ }).click();
  await expect(page.getByRole('heading', { name: 'Default plan' })).toBeVisible();
  await showTabs();
  await expect(tabs.getByRole('link', { name: 'Default plan', exact: true })).toBeVisible();
  await expect(tabs.getByRole('link', { name: 'Synthetic tab plan', exact: true })).toHaveCount(0);
});
