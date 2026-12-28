import { expect, test } from './fixtures.ts';
import { degreeAuditLink, importTranscript, signUpAndOnboard } from './journeys.ts';

test('a student with no transcript opens the degree audit and sees what is still missing', async ({ page }) => {
  await signUpAndOnboard(page);

  await degreeAuditLink(page).click();

  await expect(page).toHaveURL('/audit');
  await expect(page.getByRole('heading', { level: 1, name: 'Degree audit' })).toBeVisible();
  await expect(page.getByTestId('no-transcript')).toBeVisible();
  await expect(page.getByTestId('graduation-status')).toHaveText(/not ready to graduate yet/i);
  await expect(page.getByTestId('credits-toward-total')).toBeVisible();
  await expect(page.getByTestId('credits-remaining')).toHaveText(/^\d+ credits left$/);
  await expect(page.getByTestId('conditions-not-checked')).toBeHidden();
  await page.getByRole('button', { name: 'What this result covers' }).click();
  await expect(page.getByRole('dialog').getByTestId('conditions-not-checked')).toBeVisible();
  await expect(page.getByRole('dialog').getByTestId('basis')).toBeVisible();
});

test('a student sees passed credits from the saved transcript count toward their degree', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page);
  await page.goto('/audit');
  await expect(page.getByTestId('credits-toward-total')).toHaveText(/^4 \/ /);
  await expect(page.getByTestId('no-transcript')).toHaveCount(0);
});

test('a student sees how much is left to graduate after passing one course', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page);
  await page.goto('/audit');
  const [passed, total] = (await page.getByTestId('credits-toward-total').innerText()).match(/\d+/g)!.map(Number);
  await expect(page.getByTestId('credits-remaining')).toHaveText(`${total! - passed!} credits left`);
  await expect(page.getByTestId('conditions-unmet')).toHaveCount(0);
  await expect(page.getByTestId('graduation-status')).toContainText(/not ready to graduate yet/i);
});

test('a student views past-term results and returns to current progress', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page);
  await page.goto('/dashboard');
  await page.getByTestId('term-label').click();
  await page.getByRole('option', { name: /T1 24/ }).first().click();
  await expect(page.getByTestId('term-gpa')).toContainText('8.7');
  await page.getByTestId('back-to-now').click();
  await expect(page.getByTestId('back-to-now')).toBeDisabled();
  await expect(page.getByTestId('term-gpa')).toHaveCount(0);
});

test('a student sees the accumulated GPA and classification in the audit', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page);
  await page.goto('/audit');
  await expect(page.getByTestId('gpa-accumulated-average')).toHaveText('8.70');
  await expect(page.getByTestId('gpa-classification')).toHaveText('Very good');
});

test('a student follows a requirement group from the dashboard to its audit details', async ({ page }) => {
  await signUpAndOnboard(page);
  await importTranscript(page);
  await page.goto('/dashboard');
  const group = page.getByTestId('group').filter({ hasText: 'Computer Science (A): compulsory' });
  await group.locator('summary').click();
  await group.getByRole('link', { name: 'Open in degree audit' }).click();
  await expect(page).toHaveURL(/\/audit#group-/);
  await expect(page.getByTestId('group').filter({ hasText: 'Computer Science (A): compulsory' })).toBeInViewport();
});
