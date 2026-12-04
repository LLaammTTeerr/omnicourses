import { expect, test } from './fixtures.ts';
import { addCourse, openPlan, sharePlan, signOut, signUpAndOnboard } from './journeys.ts';

test('a signed-out visitor opens a valid shared plan', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  const url = await sharePlan(page);
  await signOut(page);
  await page.goto(url);
  await expect(page.getByRole('heading', { name: 'Default plan' })).toBeVisible();
});

test('a visitor sees the unavailable page for a revoked link', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  const url = await sharePlan(page);
  await page.getByTestId('stop-sharing').click();
  await expect(page.getByTestId('create-share-link')).toBeEnabled();
  await page.goto(url);
  await expect(page.getByTestId('not-shared')).toBeVisible();
});

test('a visitor can read a shared plan without any planner edit controls', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  await page.goto(await sharePlan(page));
  await expect(page.getByTestId('readonly-banner')).toBeVisible();
  await expect(page.getByTestId('tray')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('a visitor sees the courses and term saved by the plan owner', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  await addCourse(page, 'CS251');
  await page.goto(await sharePlan(page));
  const terms = page.getByTestId('shared-terms');
  await expect(terms.getByRole('heading').first()).toBeVisible();
  await expect(terms.getByTestId('placement-CS251')).toBeVisible();
});

test('a visitor sees the unavailable page for a malformed shared token', async ({ page }) => {
  await page.goto('/shared/not-a-valid-token');
  await expect(page.getByTestId('not-shared')).toBeVisible();
});
