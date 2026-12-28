import { expect, test } from './fixtures.ts';
import { importTranscript, signUpAndOnboard } from './journeys.ts';

test('a student sees the curriculum summary and course cards', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  await expect(page.getByTestId('summary')).toHaveText(/\d+ courses · \d+ credits to graduate/);
  await expect(page.getByTestId('course-CS251').first()).toBeVisible();
});

test('a student searches by code and opens the matching course drawer', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  await page.getByLabel('Search courses').fill('CS251');
  await expect(page.getByTestId('course-CS470')).toHaveCount(0);
  await page.getByTestId('course-CS251').first().click();
  await expect(page.getByRole('dialog')).toContainText('CS251');
  await expect(page.getByTestId('no-prerequisites')).toContainText('No prerequisite');
});

test('a student closes a course drawer and returns to the course list', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  await page.getByLabel('Search courses').fill('CS251');
  const course = page.getByTestId('course-CS251').first();
  await course.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(course).toBeFocused();
});

test('a student closes a course drawer by clicking outside it', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  await page.getByLabel('Search courses').fill('CS251');
  const course = page.getByTestId('course-CS251').first();
  await course.click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  const { x: drawerLeft, y: drawerTop } = (await drawer.boundingBox())!;
  const OUTSIDE = 8;
  await page.mouse.click(drawerLeft > OUTSIDE ? drawerLeft / 2 : page.viewportSize()!.width / 2, drawerLeft > OUTSIDE ? OUTSIDE : drawerTop / 2);
  await expect(drawer).toHaveCount(0);
  await expect(course).toBeFocused();
});

test('a student opens a closed requirement group and then a course in it', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  const graduation = page.getByTestId('group').filter({ has: page.getByTestId('course-CS470') });
  await graduation.getByRole('button', { name: /^Graduation/ }).click();
  await graduation.getByTestId('course-CS470').click();
  await expect(page.getByRole('dialog')).toContainText('CS470');
});

test('a student filters the curriculum to one requirement group', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  const filters = page.getByRole('group', { name: 'Filter by group' });
  const groupFilter = filters.getByRole('button').nth(1);
  await expect.poll(() => page.getByTestId('group').count()).toBeGreaterThan(1);
  await groupFilter.click();
  await expect(groupFilter).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('group')).toHaveCount(1);
});

test('a student sees CS470 unlock after saving a passing CS469 result', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  const course = page.getByTestId('course-CS470').first();
  const findCourse = () => page.getByLabel('Search courses').fill('CS470');
  await findCourse();
  await expect(course.getByTestId('course-readiness')).toHaveText('Prerequisites not met');
  await course.click();
  await expect(page.getByTestId('readiness-note')).toContainText('Needs first: CS469');
  await importTranscript(page, '2024-2\tCS469\tSynthetic capstone attempt\t5\t8.3');
  await page.goto('/explorer');
  await findCourse();
  await expect(course.getByTestId('course-readiness')).toHaveText('Prerequisites met');
});

test('a student finds courses after clearing a no-match search and choosing a cohort', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  const search = page.getByLabel('Search courses');
  await search.fill('PA5 no matching course');
  await expect(page.getByText('No course matches.', { exact: true })).toBeVisible();
  await page.getByLabel('Cohort', { exact: true }).click();
  await page.getByRole('option', { name: 'Cohort 2025' }).click();
  await search.clear();
  await expect(page.getByTestId('summary')).toContainText('courses');
  await expect(page.getByTestId('course-CS251').first()).toBeVisible();
});
