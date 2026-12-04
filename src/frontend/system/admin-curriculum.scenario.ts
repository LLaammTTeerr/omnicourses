import { randomUUID } from 'node:crypto';
import { makeAdmin } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

const CURRICULUM = '/admin/curriculum';

test('a program administrator opens their curriculum and sees requirement groups', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await expect(page.getByTestId('admin-held')).toContainText('APCS');
  await expect(page.getByTestId('group-row').first()).toBeVisible();
});

test('a program administrator adds and renames a synthetic requirement group', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const group = `PA5 group ${randomUUID()}`;
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill(group);
  await page.getByRole('radio', { name: 'Elective' }).check();
  await page.getByTestId('dialog-save').click();
  await expect(page.getByRole('rowheader', { name: group, exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Edit the group ${group}` }).click();
  await page.getByLabel('Group name').fill(`${group} edited`);
  await page.getByTestId('dialog-save').click();
  await expect(page.getByRole('rowheader', { name: `${group} edited`, exact: true })).toBeVisible();
  await page.getByRole('button', { name: `Delete the group ${group} edited` }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByRole('rowheader', { name: `${group} edited`, exact: true })).toHaveCount(0);
});

test('a program administrator sees validation for an unnamed group', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByTestId('dialog-save').click();
  await expect(page.getByLabel('Group name')).toHaveAttribute('aria-invalid', 'true');
});

test('a program administrator is asked to remove example rows from the CSV template', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto('/admin/import?type=group_links');
  const download = page.waitForEvent('download');
  await page.getByTestId('import-template').click();
  await page.getByTestId('import-file').setInputFiles(await (await download).path());
  await expect(page.getByTestId('import-file-problem')).toContainText('still has the example rows');
  await expect(page.getByTestId('import-preview')).toBeDisabled();
});

test('a student without a grant cannot open the curriculum editor', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto(CURRICULUM);
  await expect(page.getByTestId('admin-no-permission')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add group' })).toHaveCount(0);
});

test('a program administrator can inspect offering terms and cancel the edit', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const groups = page.getByTestId('group-row');
  await groups.first().getByTestId('group-open').click();
  const termsButton = page.getByTestId('edit-terms').first();
  const course = await termsButton.getAttribute('aria-label');
  await termsButton.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toContainText(course!.split(' ').at(-1)!);
  await dialog.getByRole('checkbox', { name: 'Term 1', exact: true }).check();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await termsButton.click();
  await expect(dialog.getByRole('checkbox', { name: 'Term 1', exact: true })).not.toBeChecked();
});

test('a program administrator opens and cancels changes to a cohort', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByRole('button', { name: /Edit the details of the cohort/ }).click();
  const dialog = page.getByRole('dialog');
  const initialName = await dialog.getByLabel('Vietnamese name').inputValue();
  await dialog.getByLabel('Vietnamese name').fill('Synthetic proposed cohort name');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: /Edit the details of the cohort/ }).click();
  await expect(dialog.getByLabel('Vietnamese name')).toHaveValue(initialName);
});
