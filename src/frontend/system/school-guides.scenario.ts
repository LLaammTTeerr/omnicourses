import { expect, test } from './fixtures.ts';
import { addCourse, closeSheet, openCourses, openPlan, signUpAndOnboard } from './journeys.ts';

const GUIDE = '/guides/zz-six-months';
const FRESH_GUIDE = '/guides/zz-fresh';
const REGISTRATION_GUIDE = '/guides/register-courses';
const STALE_GUIDE = '/guides/zz-six-months-and-a-day';

test('a signed-out visitor browses the school task guides', async ({ page }) => {
  await page.goto('/guides');
  await expect(page).toHaveURL('/guides');
  await expect(page.getByRole('link', { name: 'Test guide zz-six-months', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Test guide zz-draft', exact: true })).toHaveCount(0);
});

test('a visitor sees no matches after searching for an unknown task', async ({ page }) => {
  await page.goto('/guides');
  await page.getByRole('searchbox').fill('PA5 nonexistent guide');
  await expect(page.getByTestId('no-match')).toBeVisible();
});

test('a visitor opens a guide and reads its steps in order', async ({ page }) => {
  await page.goto('/guides');
  await page.getByRole('link', { name: 'Test guide zz-six-months', exact: true }).click();
  await expect(page.getByTestId('steps').getByRole('listitem')).toHaveText(['Open the test portal.', 'Press “Gửi” (Send).']);
});

test('a visitor sees the guide portal link is set to open in a new tab', async ({ page }) => {
  await page.goto(GUIDE);
  const portal = page.getByTestId('open-portal');
  await expect(portal).toHaveAttribute('href', 'https://example.com/portal/zz-six-months');
  await expect(portal).toHaveAttribute('target', '_blank');
});

test('a visitor sees the out-of-date note on a stale guide', async ({ page }) => {
  await page.goto(FRESH_GUIDE);
  await expect(page.getByRole('heading', { name: 'Test guide zz-fresh' })).toBeVisible();
  await expect(page.getByTestId('out-of-date')).toHaveCount(0);
  await page.goto(STALE_GUIDE);
  await expect(page.getByTestId('out-of-date')).toBeVisible();
});

test('a visitor is invited to sign in for their course codes on the registration guide', async ({ page }) => {
  await page.goto(REGISTRATION_GUIDE);
  await page.getByTestId('term-codes').getByRole('link').click();
  await expect(page).toHaveURL(`/sign-in?redirect=${REGISTRATION_GUIDE}`);
});

test('a student copies the course codes of next term from the registration guide', async ({ page }) => {
  await signUpAndOnboard(page);
  await openPlan(page);
  const addNextTerm = page.getByTestId('add-row');
  const nextTerm = (await addNextTerm.innerText()).trim().replace(/^Add /, '');
  expect(nextTerm).toMatch(/^Term \d/);
  await addNextTerm.click();
  await openCourses(page);
  await page.getByTestId('add-to').click();
  await page.getByRole('option', { name: nextTerm }).click();
  await closeSheet(page);
  await addCourse(page, 'CS251');
  await addCourse(page, 'CS252');
  await page.goto(REGISTRATION_GUIDE);
  const codes = page.getByTestId('term-codes');
  await expect(codes.getByRole('heading')).toContainText(nextTerm);
  await expect(codes.getByTestId('term-course')).toHaveCount(2);
  await expect(codes).toContainText('CS251');
  await expect(codes).toContainText('CS252');
  await codes.getByTestId('copy-all').click();
  await expect(codes.getByTestId('copied').or(codes.getByTestId('manual-copy'))).toBeAttached();
});
