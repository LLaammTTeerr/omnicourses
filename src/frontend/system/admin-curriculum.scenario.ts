import { randomUUID } from 'node:crypto';
import { makeAdmin, openGroupOnPhone } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';
import { closeSheet, csvHeader, signUpAndOnboard } from './journeys.ts';

const CURRICULUM = '/admin/curriculum';

test('a program administrator opens their curriculum and sees requirement groups', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await expect(page.getByTestId('admin-program')).toContainText('APCS');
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
  await openGroupOnPhone(page, group);
  await page.getByRole('button', { name: `Edit the group ${group}` }).click();
  await page.getByLabel('Group name').fill(`${group} edited`);
  await page.getByTestId('dialog-save').click();
  await expect(page.getByTestId('dialog-save')).toHaveCount(0);
  await closeSheet(page);
  await expect(page.getByRole('rowheader', { name: `${group} edited`, exact: true })).toBeVisible();
  await openGroupOnPhone(page, `${group} edited`);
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

test('a program administrator is asked to remove example rows from the CSV template', async ({ page }, info) => {
  await makeAdmin(page, 'program_admin');
  await page.goto('/admin/import?type=group_links');
  const download = page.waitForEvent('download');
  await page.getByTestId('import-template').click();
  const template = await download;
  const saved = info.outputPath(template.suggestedFilename());
  await template.saveAs(saved);
  await page.getByTestId('import-file').setInputFiles(saved);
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
  await page.getByTestId('course-open').first().click();
  const termsButton = page.getByTestId('course-drawer').getByTestId('edit-terms');
  const course = await termsButton.getAttribute('aria-label');
  await termsButton.click();
  const dialog = page.getByTestId('terms-dialog');
  await expect(dialog.getByRole('heading')).toContainText(course!.split(' ').at(-1)!);
  await dialog.getByRole('checkbox', { name: 'Term 1', exact: true }).check();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await termsButton.click();
  await expect(dialog.getByRole('checkbox', { name: 'Term 1', exact: true })).not.toBeChecked();
});

test('a program administrator opens and cancels changes to a cohort', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByRole('button', { name: /Edit the cohort/ }).click();
  const dialog = page.getByRole('dialog');
  const initialName = await dialog.getByLabel('Vietnamese name').inputValue();
  await dialog.getByLabel('Vietnamese name').fill('Synthetic proposed cohort name');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: /Edit the cohort/ }).click();
  await expect(dialog.getByLabel('Vietnamese name')).toHaveValue(initialName);
});

test('a program administrator is refused when adding an unknown course to a group', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const panel = page.getByTestId('group-panel');
  await panel.getByLabel('Course code').fill('PA5UNKNOWN');
  await panel.getByRole('button', { name: 'Add course to group' }).click();
  await expect(panel.getByRole('alert')).toContainText('The catalog has no such code');
});

test('a program administrator can inspect the recorded prerequisites of a course', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const firstGroup = page.getByTestId('group-row').first();
  await firstGroup.getByTestId('group-open').click();
  const course = page.getByTestId('group-panel').getByTestId('course-row').first();
  await course.getByTestId('course-open').click();
  await page.getByTestId('course-drawer').getByRole('button', { name: /Edit the prerequisites/ }).click();
  const dialog = page.getByTestId('prerequisites-dialog');
  await expect(dialog.getByRole('radio', { name: 'No prerequisite', exact: true })).toBeChecked();
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText(/Enter at least one code/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(course.getByTestId('prerequisites')).toContainText('None');
});

test('a program administrator previews a CSV course link and removes it after confirming', async ({ page, isMobile }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const group = `PA5 CSV group ${randomUUID()}`;
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill(group);
  await page.getByRole('radio', { name: 'Elective' }).check();
  await page.getByTestId('dialog-save').click();
  await expect(page.getByRole('button', { name: `${isMobile ? 'Open' : 'Open now:'} the group ${group}` })).toHaveAttribute('aria-expanded', String(!isMobile));
  await page.getByRole('link', { name: 'Import from CSV' }).click();
  const header = await csvHeader(page);
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-group-links.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\n"${group}",CS251\n`),
  });
  await page.getByTestId('import-preview').click();
  await expect(page.getByTestId('import-row')).toContainText('CS251');
  await page.getByTestId('import-confirm').click();
  await expect(page.getByText('Saved the file: 1 new, 0 changed.')).toBeVisible();
  await page.goto(CURRICULUM);
  await page.getByRole('button', { name: `Open the group ${group}` }).click();
  const panel = page.getByTestId('group-panel');
  await panel.getByRole('button', { name: 'Remove CS251 from the group' }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(panel.getByTestId('no-courses')).toBeVisible();
  await page.getByRole('button', { name: `Delete the group ${group}` }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByRole('rowheader', { name: group, exact: true })).toHaveCount(0);
});
