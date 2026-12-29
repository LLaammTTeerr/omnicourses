import type { Page } from '@playwright/test';
import { expect, test } from './fixtures.ts';
import { importTranscript, signUpAndOnboard } from './journeys.ts';

const COURSE = 'CS251';

async function openScores(page: Page) {
  const row = page.getByTestId('score-row').filter({ hasText: COURSE });
  await row.getByTestId('score-toggle').click();
  return row.getByTestId('components');
}

test.beforeEach(async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page);
  await page.goto('/transcript');
});

test('a student records the component scores of a course and finds them after a reload', async ({ page }) => {
  let scores = await openScores(page);
  await scores.getByTestId('edit-components').click();
  const lines = scores.getByTestId('component');
  while ((await lines.count()) < 2) await scores.getByTestId('add-component').click();
  while ((await lines.count()) > 2) await lines.last().getByTestId('remove-component').click();

  const firstName = scores.getByRole('combobox', { name: 'Component, 1' });
  await firstName.clear();
  await firstName.fill('Mid');
  await scores.getByRole('option', { name: 'Midterm', exact: true }).click();
  await scores.getByRole('combobox', { name: 'Component, 2' }).fill('Written exam');
  await lines.nth(0).getByTestId('weight').fill('40');
  await lines.nth(1).getByTestId('weight').fill('60');
  await lines.nth(0).getByTestId('score').fill('8');
  await lines.nth(1).getByTestId('score').fill('9.5');
  await scores.getByTestId('save-components').click();
  await expect(scores.getByTestId('save-components')).toHaveCount(0);

  await page.reload();
  scores = await openScores(page);
  await expect(scores.getByTestId('component')).toHaveCount(2);
  await expect(scores.getByTestId('component').nth(0)).toContainText('Midterm');
  await expect(scores.getByTestId('component').nth(1)).toContainText('Written exam');
  await expect(scores.getByTestId('final-grade')).toContainText('8.9');
});

test('a student cannot save component weights that do not add up to 100', async ({ page }) => {
  const scores = await openScores(page);
  await scores.getByTestId('edit-components').click();
  await scores.getByRole('combobox', { name: 'Component, 1' }).fill('Written exam');
  await scores.getByTestId('weight').fill('10');
  await expect(scores.getByTestId('weight-sum')).toContainText('10 / 100');
  await expect(scores.getByTestId('save-components')).toBeDisabled();
  await scores.getByTestId('weight').fill('100');
  await expect(scores.getByTestId('save-components')).toBeEnabled();
  await scores.getByTestId('cancel-components').click();
  await expect(scores.getByTestId('component')).toHaveCount(0);
});
