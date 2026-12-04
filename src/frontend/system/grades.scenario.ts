import { expect, test } from './fixtures.ts';
import { importTranscript, signUpAndOnboard } from './journeys.ts';

test.beforeEach(async ({ page }) => {
  await signUpAndOnboard(page);
});

test('a student sees the final grade and passing status for a completed course', async ({ page }) => {
  await importTranscript(page);
  await page.goto('/audit');
  const row = page.getByTestId('course-CS251').first();
  await expect(row).toContainText('Passed');
  await expect(row).toContainText('8.7');
});

test('a student sees that a failed course has no passing credit yet', async ({ page }) => {
  await importTranscript(page, '2024-1\tCS251\tSynthetic programming course\t4\t3.2');
  await page.goto('/audit');
  const row = page.getByTestId('course-CS251').first();
  await expect(row).toContainText('Not passed');
  await expect(row).toContainText('3.2');
  await expect(page.getByTestId('term-2024-1').getByTestId('term-passed')).toHaveText('0');
});

test('a student sees the official passing attempt after a retake', async ({ page }) => {
  await importTranscript(page, '2024-1\tCS251\tSynthetic programming course\t4\t3.2\n2024-2\tCS251\tSynthetic programming course\t4\t8.7');
  await page.goto('/audit');
  await expect(page.getByTestId('course-CS251').first()).toContainText('8.7');
  await expect(page.getByTestId('term-2024-1').getByTestId('term-average')).toHaveText('3.2');
  await expect(page.getByTestId('term-2024-2').getByTestId('term-average')).toHaveText('8.7');
});

test('a student without grades sees no calculated GPA or term results', async ({ page }) => {
  await page.goto('/audit');
  await expect(page.getByTestId('no-transcript')).toBeVisible();
  await expect(page.getByTestId('gpa-classification')).toHaveText('–');
  await expect(page.getByTestId('terms')).toHaveCount(0);
});

test('a student sees a grade outside the curriculum listed separately', async ({ page }) => {
  await importTranscript(page, '2024-1\tPA5OUTSIDE\tSynthetic outside course\t3\t7.9');
  await page.goto('/audit');
  await expect(page.getByTestId('unmatched')).toContainText('PA5OUTSIDE');
  await expect(page.getByTestId('unmatched')).toContainText('7.9');
});

test('a student expands a dashboard requirement group to see a failed course result', async ({ page }) => {
  await importTranscript(page, '2024-1\tCS251\tSynthetic programming course\t4\t3.2\n2024-2\tCS252\tSynthetic computing course\t4\t8.7');
  await page.goto('/dashboard');
  const group = page.getByTestId('group').filter({ hasText: 'CS251' });
  await group.locator('summary').click();
  await expect(group.getByText('Failed', { exact: true })).toBeVisible();
  await expect(group.getByText('3.2', { exact: false }).first()).toBeVisible();
  await expect(group.getByText('Passed', { exact: true })).toBeVisible();
});
