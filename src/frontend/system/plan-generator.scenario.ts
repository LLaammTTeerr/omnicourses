import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

test('a student generates a plan from the plans page and opens the saved courses in the planner', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto('/plans/all');
  await page.getByTestId('generate-plan').click();
  await expect(page).toHaveURL('/plans/new');
  await expect(page.getByTestId('generator-no-transcript')).toBeVisible();
  await page.getByRole('button', { name: 'Generate plan', exact: true }).click();
  const preview = page.getByTestId('generated-preview');
  await expect(preview.getByTestId('estimated-graduation')).toBeVisible();
  await expect(preview.getByTestId('generated-placement').filter({ hasText: 'CS251' })).toBeVisible();

  await page.getByRole('button', { name: 'Save plan', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Plan name').fill('Synthetic generated plan');
  await dialog.getByRole('button', { name: 'Save plan', exact: true }).click();
  await expect(page).toHaveURL(/\/plans\/[\da-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'Synthetic generated plan', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('tile-CS251')).toBeVisible();
});
