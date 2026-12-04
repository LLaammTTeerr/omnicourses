import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

test('a student with no transcript opens the degree audit and sees what is still missing', async ({ page }) => {
  await signUpAndOnboard(page);

  await page.getByRole('link', { name: 'Degree audit' }).first().click();

  await expect(page).toHaveURL(/\/audit$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Degree audit' })).toBeVisible();
  await expect(page.getByTestId('no-transcript')).toBeVisible();
  await expect(page.getByTestId('graduation-status')).toHaveText(/not ready to graduate yet/i);
  await expect(page.getByTestId('credits-toward-total')).toBeVisible();
  await expect(page.getByTestId('conditions-unmet')).toBeVisible();
});
