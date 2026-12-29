import type { Page } from '@playwright/test';
import { API_URL } from './environment.mjs';
import { expect, test } from './fixtures.ts';
import { addCourse, importTranscript, openCourses, openPlan, sharePlan, signOut, signUpAndOnboard } from './journeys.ts';

async function openPublicPlan(page: Page, url: string): Promise<unknown> {
  const token = new URL(url).pathname.replace(/^\/shared\//, '');
  await signOut(page);
  const received = page.waitForResponse(`${API_URL}/shared-plans/${token}`);
  await page.goto(url);
  const response = await received;
  expect(response.ok()).toBe(true);
  return response.json();
}

const sharingTest = test.extend<{ ownerEmail: string }>({
  ownerEmail: [
    async ({ page }, use) => {
      const owner = await signUpAndOnboard(page);
      await openPlan(page);
      await use(owner.email);
    },
    { auto: true },
  ],
});

sharingTest('a student creates a share link with the owner name hidden by default', async ({ page, ownerEmail }) => {
  const url = await sharePlan(page);
  await expect(page.getByTestId('share-show-name')).not.toBeChecked();
  await expect(page.getByTestId('open-shared-plan')).toHaveAttribute('href', new URL(url).pathname);
  const shared = await openPublicPlan(page, url);
  expect(shared).toHaveProperty('ownerName', null);
  expect(JSON.stringify(shared)).not.toContain(ownerEmail);
  await expect(page.getByRole('heading', { name: 'Default plan' })).toBeVisible();
  await expect(page.getByTestId('owner-name')).toHaveCount(0);
});

sharingTest('a student revokes a share link from the share dialog', async ({ page }) => {
  await sharePlan(page);
  await page.getByTestId('stop-sharing').click();
  await expect(page.getByTestId('share-url')).toHaveCount(0);
  await expect(page.getByTestId('create-share-link')).toBeEnabled();
});

sharingTest('a student sends the shared plan to the browser print command', async ({ page }) => {
  await addCourse(page, 'CS251');
  const url = await sharePlan(page);
  await page.addInitScript(() => {
    window.print = () => { document.body.dataset.printRequested = 'true'; };
  });
  await page.goto(url);
  await expect(page.getByTestId('placement-CS251')).toBeVisible();
  await page.getByRole('button', { name: 'Print / Save as PDF' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-print-requested', 'true');
});

sharingTest('a student copies a plan and can open the copy separately', async ({ page }) => {
  const original = page.url();
  await addCourse(page, 'CS251');
  await page.getByTestId('back-to-list').click();
  await page.getByTestId('copy').click();
  await page.getByRole('link', { name: 'Copy of Default plan', exact: true }).click();
  expect(page.url()).not.toBe(original);
  await expect(page.getByTestId('tile-CS251')).toBeVisible();
});

sharingTest('a student renames a plan and the new name survives a reload', async ({ page }) => {
  await page.getByTestId('back-to-list').click();
  await page.getByTestId('rename').click();
  await page.getByLabel('Plan name').fill('Synthetic semester roadmap');
  await page.getByRole('dialog').getByRole('button', { name: /Save|Rename/ }).click();
  await expect(page.getByTestId('plan')).toContainText('Synthetic semester roadmap');
  await page.reload();
  await expect(page.getByTestId('plan')).toContainText('Synthetic semester roadmap');
});

sharingTest('a student changes their share link to show the owner name', async ({ page }) => {
  const url = await sharePlan(page);
  await page.getByTestId('share-show-name').check();
  await page.getByTestId('save-share-options').click();
  await expect(page.getByText('Saved sharing options.', { exact: true })).toBeVisible();
  await page.goto(url);
  await expect(page.getByTestId('owner-name')).toContainText('System Test Student');
});

sharingTest('a student creates a second plan and deletes it from the plan list', async ({ page }) => {
  await page.getByTestId('back-to-list').click();
  await page.getByTestId('new-plan').click();
  await page.getByLabel('Plan name').fill('Synthetic alternate plan');
  await page.getByRole('dialog').getByRole('button', { name: /Create/ }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic alternate plan' })).toBeVisible();
  await page.getByTestId('back-to-list').click();
  const card = page.getByTestId('plan').filter({ hasText: 'Synthetic alternate plan' });
  await expect(card).toBeVisible();
  await card.getByTestId('delete').click();
  await page.getByRole('alertdialog').getByRole('button', { name: /Delete/ }).click();
  await expect(card).toHaveCount(0);
  await expect(page.getByTestId('plan')).toContainText('Default plan');
});

sharingTest('a student opts in to sharing transcript-derived checks without sharing grades', async ({ page, ownerEmail }) => {
  await importTranscript(page);
  await page.goto('/plans');
  await openCourses(page);
  await page.getByTestId('pool-group').click();
  await page.getByRole('option', { name: /^Retake/ }).click();
  await addCourse(page, 'CS251');
  const url = await sharePlan(page);
  await page.getByTestId('share-show-transcript-checks').check();
  await expect(page.getByTestId('transcript-checks-warning')).toBeVisible();
  await page.getByTestId('save-share-options').click();
  await expect(page.getByText('Saved sharing options.', { exact: true })).toBeVisible();
  const shared = await openPublicPlan(page, url);
  const payload = JSON.stringify(shared);
  expect(payload).not.toContain(ownerEmail);
  expect(payload).not.toMatch(/"grades?":|[:[,](?:"8\.7"|8\.7)[,}\]]/i);
  await expect(page.getByTestId('shared-coverage')).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('8.7');
});

sharingTest('a student can select and copy a share URL when the browser refuses clipboard access', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = async () => { throw new DOMException('Synthetic clipboard refusal', 'NotAllowedError'); };
    document.execCommand = () => false;
  });
  await page.reload();
  const url = await sharePlan(page);
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByTestId('copy-fallback-notice')).toContainText('Link selected');
  await expect(page.getByTestId('share-url')).toBeFocused();
  expect(await page.getByTestId('share-url').evaluate((input: HTMLInputElement) =>
    input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0),
  )).toBe(url);
});
