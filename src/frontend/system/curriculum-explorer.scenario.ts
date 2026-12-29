import { expect, test } from './fixtures.ts';
import { importTranscript, signUpAndOnboard } from './journeys.ts';

test('a student sees the curriculum summary and course cards', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  await expect(page.getByTestId('summary')).toHaveText(/^\d+ credits to graduate$/);
  await expect(page.getByTestId('match-count')).toHaveText(/^\d+ courses$/);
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

test('a student opens a course of any requirement group without opening the group first', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  const graduation = page.getByTestId('group').filter({ has: page.getByTestId('course-CS470') });
  await expect(graduation.getByRole('heading', { name: /^Graduation/ })).toBeVisible();
  await graduation.getByTestId('course-CS470').click();
  await expect(page.getByRole('dialog')).toContainText('CS470');
});

test('a student filters the curriculum to one requirement group', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  const groupFilter = page.getByRole('combobox', { name: 'Filter by group' });
  await expect.poll(() => page.getByTestId('group').count()).toBeGreaterThan(1);
  await groupFilter.click();
  await page.getByRole('option').nth(1).click();
  await expect(page.getByTestId('group')).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('group')).toHaveCount(1);
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect.poll(() => page.getByTestId('group').count()).toBeGreaterThan(1);
});

test('a student filters to the courses they passed, leaves, and finds the filter again with Back', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page, '2024-1\tCS160\tSynthetic first course\t4\t8.5');
  await page.goto('/explorer');
  await page.getByRole('combobox', { name: 'Status' }).click();
  await page.getByRole('option', { name: 'Passed 1', exact: true }).click();
  await expect(page.getByTestId('match-count')).toHaveText('1 course');
  await expect(page.getByTestId('course-CS160')).toHaveCount(1);
  await page.getByTestId('course-CS160').click();
  await page.getByTestId('open-planner').click();
  await expect(page).toHaveURL(/\/plans/);
  await page.goBack();
  await expect(page.getByTestId('match-count')).toHaveText('1 course');
  await expect(page.getByTestId('course-CS160')).toBeVisible();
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
  await expect(page.getByTestId('match-count')).toContainText('courses');
  await expect(page.getByTestId('course-CS251').first()).toBeVisible();
});

test('a student follows the capstone prerequisite on the prerequisite graph and opens the course', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/explorer');
  await page.getByRole('tab', { name: 'Prerequisite graph' }).click();
  const arrow = page.getByTestId('graph-edge').and(page.locator('[data-from="CS469"][data-to="CS470"]'));
  await expect(arrow).toHaveCount(1);
  const first = page.getByTestId('graph-node-CS469');
  await first.click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('graph-chain')).toContainText('Opens up: CS470');
  await page.getByTestId('graph-node-CS470').click();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('graph-chain')).toContainText('Pass first: CS469');
  await page.getByRole('button', { name: 'View course' }).click();
  await expect(page.getByRole('dialog')).toContainText('CS470');
});
