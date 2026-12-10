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

test('a program administrator is refused when adding an unknown course to a group', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const panel = page.getByTestId('group-panel');
  await panel.getByLabel('Course code').fill('PA5UNKNOWN');
  await panel.getByRole('button', { name: 'Add course to group' }).click();
  await expect(panel.getByRole('alert')).toContainText('the catalog has no course');
});

test('a program administrator can inspect the recorded prerequisites of a course', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const firstGroup = page.getByTestId('group-row').first();
  await firstGroup.getByTestId('group-open').click();
  const course = page.getByTestId('group-panel').getByTestId('course-row').first();
  await course.getByRole('button', { name: /Edit the prerequisites/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('radio', { name: 'No prerequisite', exact: true })).toBeChecked();
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByText(/Enter at least one code/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(course.getByTestId('prerequisites')).toContainText('No prerequisite');
});

test('a program administrator previews a CSV course link and removes it after confirming', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const group = `PA5 CSV group ${randomUUID()}`;
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill(group);
  await page.getByRole('radio', { name: 'Elective' }).check();
  await page.getByTestId('dialog-save').click();
  await page.getByRole('button', { name: `Open the group ${group}` }).click();
  await page.getByRole('link', { name: 'Import group courses from a CSV file' }).click();
  const header = await page.getByTestId('import-header').inputValue();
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

test('a program administrator saves offering terms and returns them to not recorded', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const course = page.getByTestId('group-panel').getByTestId('course-row').first();
  const code = await course.getAttribute('data-course');

  await course.getByTestId('edit-terms').click();
  const dialog = page.getByTestId('terms-dialog');
  await dialog.getByTestId('term-1').check();
  await dialog.getByTestId('term-2').check();
  await dialog.getByTestId('dialog-save').click();

  await expect(page.getByTestId('toast')).toContainText(`Saved the offering terms of ${code}.`);
  await expect(course.getByTestId('offering-terms')).toHaveAttribute('data-state', 'recorded');
  await expect(course.getByTestId('offering-terms')).toContainText('Term 1');

  await course.getByTestId('edit-terms').click();
  await dialog.getByTestId('term-1').uncheck();
  await dialog.getByTestId('term-2').uncheck();
  await dialog.getByTestId('dialog-save').click();

  await expect(page.getByTestId('toast')).toContainText(`The offering terms of ${code} are back to “Not recorded”.`);
  await expect(course.getByTestId('offering-terms')).toHaveAttribute('data-state', 'not-recorded');
});

test('a program administrator saves and clears the prerequisites of a course', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const courses = page.getByTestId('group-panel').getByTestId('course-row');
  const code = await courses.nth(0).getAttribute('data-course');
  const prerequisite = await courses.nth(1).getAttribute('data-course');

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  const dialog = page.getByTestId('prerequisites-dialog');
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByTestId('prerequisite-codes').fill(prerequisite!);
  await dialog.getByTestId('dialog-save').click();

  await expect(page.getByTestId('toast')).toContainText(`Saved the prerequisites of ${code}.`);
  await expect(courses.nth(0).getByTestId('prerequisites')).toHaveAttribute('data-state', 'recorded');
  await expect(courses.nth(0).getByTestId('prerequisites')).toContainText(prerequisite!);

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  await dialog.getByRole('radio', { name: 'Not recorded (unknown)', exact: true }).check();
  await dialog.getByTestId('dialog-save').click();

  await expect(page.getByTestId('toast')).toContainText(`The prerequisites of ${code} are back to “Not recorded”.`);
  await expect(courses.nth(0).getByTestId('prerequisites')).toHaveAttribute('data-state', 'not-recorded');

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  await dialog.getByRole('radio', { name: 'No prerequisite', exact: true }).check();
  await dialog.getByTestId('dialog-save').click();

  await expect(courses.nth(0).getByTestId('prerequisites')).toHaveAttribute('data-state', 'none');
});

test('a program administrator sees repeated and unknown prerequisite codes refused', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const courses = page.getByTestId('group-panel').getByTestId('course-row');
  const prerequisite = await courses.nth(1).getAttribute('data-course');

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  const dialog = page.getByTestId('prerequisites-dialog');
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByTestId('prerequisite-codes').fill(`${prerequisite}, ${prerequisite}`);
  await dialog.getByTestId('dialog-save').click();

  await expect(dialog.getByTestId('admin-problem')).toContainText(`The server refused the values entered. Nothing was saved.`);
  await dialog.getByTestId('dialog-cancel').click();

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByTestId('prerequisite-codes').fill('PA5NOPE');
  await dialog.getByTestId('dialog-save').click();

  await expect(dialog.getByTestId('admin-problem')).toContainText('The server refused the values entered. Nothing was saved.');
  await dialog.getByTestId('dialog-cancel').click();
});

test('a program administrator sees a prerequisite cycle refused', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  await page.getByTestId('group-row').first().getByTestId('group-open').click();
  const courses = page.getByTestId('group-panel').getByTestId('course-row');
  const code = await courses.nth(0).getAttribute('data-course');
  const prerequisite = await courses.nth(1).getAttribute('data-course');
  const dialog = page.getByTestId('prerequisites-dialog');

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByTestId('prerequisite-codes').fill(prerequisite!);
  await dialog.getByTestId('dialog-save').click();
  await expect(page.getByTestId('toast')).toContainText(`Saved the prerequisites of ${code}.`);

  await courses.nth(1).getByTestId('edit-prerequisites').click();
  await dialog.getByRole('radio', { name: 'Has prerequisites' }).check();
  await dialog.getByTestId('prerequisite-codes').fill(code!);
  await dialog.getByTestId('dialog-save').click();
  await expect(dialog.getByTestId('admin-problem')).toContainText('Prerequisite cycle');
  await dialog.getByTestId('dialog-cancel').click();

  await courses.nth(0).getByTestId('edit-prerequisites').click();
  await dialog.getByRole('radio', { name: 'No prerequisite', exact: true }).check();
  await dialog.getByTestId('dialog-save').click();
  await expect(courses.nth(0).getByTestId('prerequisites')).toHaveAttribute('data-state', 'none');
});

test('a program administrator links a course to a synthetic group and cannot delete the group until it is removed', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);
  const group = `PA5 linked group ${randomUUID()}`;
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill(group);
  await page.getByRole('radio', { name: 'Elective' }).check();
  await page.getByTestId('dialog-save').click();
  await page.getByRole('button', { name: `Open the group ${group}` }).click();
  const panel = page.getByTestId('group-panel');

  await panel.getByLabel('Course code').fill('CS251');
  await panel.getByRole('button', { name: 'Add course to group' }).click();
  await expect(panel.getByTestId('course-row').filter({ hasText: 'CS251' })).toBeVisible();

  await page.getByRole('button', { name: `Delete the group ${group}` }).click();
  const confirm = page.getByTestId('confirm-dialog');
  await confirm.getByTestId('confirm-yes').click();
  await expect(confirm.getByTestId('admin-problem')).toContainText('the group still has the course CS251');
  await confirm.getByTestId('confirm-no').click();

  await panel.getByRole('button', { name: 'Remove CS251 from the group' }).click();
  await page.getByTestId('confirm-dialog').getByTestId('confirm-yes').click();
  await expect(panel.getByTestId('no-courses')).toBeVisible();

  await page.getByRole('button', { name: `Delete the group ${group}` }).click();
  await page.getByTestId('confirm-dialog').getByTestId('confirm-yes').click();
  await expect(page.getByRole('rowheader', { name: group, exact: true })).toHaveCount(0);
});

test('a program administrator saves the program and cohort details instead of cancelling', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CURRICULUM);

  await page.getByRole('button', { name: /Edit the details of the program/ }).click();
  const program = page.getByTestId('program-dialog');
  const programName = await program.getByLabel('Vietnamese name').inputValue();
  const changedProgram = `${programName} (PA5)`;
  await program.getByLabel('Vietnamese name').fill(changedProgram);
  await program.getByTestId('dialog-save').click();
  await expect(program).toBeHidden();
  await expect(page.getByTestId('toast')).toContainText('Saved the program APCS.');

  await page.getByRole('button', { name: /Edit the details of the program/ }).click();
  await expect(program.getByLabel('Vietnamese name')).toHaveValue(changedProgram);
  await program.getByLabel('Vietnamese name').fill(programName);
  await program.getByTestId('dialog-save').click();
  await expect(program).toBeHidden();

  await page.getByRole('button', { name: /Edit the details of the cohort/ }).click();
  const cohort = page.getByTestId('cohort-dialog');
  const cohortName = await cohort.getByLabel('Vietnamese name').inputValue();
  const changedCohort = `${cohortName} (PA5)`;
  await cohort.getByLabel('Vietnamese name').fill(changedCohort);
  await cohort.getByTestId('dialog-save').click();
  await expect(cohort).toBeHidden();
  await expect(page.getByTestId('toast')).toContainText('Saved the cohort 2024.');

  await page.getByRole('button', { name: /Edit the details of the cohort/ }).click();
  await expect(cohort.getByLabel('Vietnamese name')).toHaveValue(changedCohort);
  await cohort.getByLabel('Vietnamese name').fill(cohortName);
  await cohort.getByTestId('dialog-save').click();
  await expect(cohort).toBeHidden();
});

test('a program administrator sees which CSV group link is refused', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto('/admin/import?type=group_links');
  const header = await page.getByTestId('import-header').inputValue();
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-refused-links.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\nNo such group,CS251\nKiến thức Computer Science (A): bắt buộc,PA5NOPE\n`),
  });
  await page.getByTestId('import-preview').click();

  const errors = page.getByTestId('import-error');
  await expect(errors).toHaveCount(2);
  await expect(errors.filter({ hasText: 'No requirement group of this cohort is named “No such group”' })).toHaveAttribute('data-field', 'requirement_group_name');
  await expect(errors.filter({ hasText: 'PA5NOPE' })).toContainText('No catalog course has the code PA5NOPE');
  await expect(page.getByTestId('import-confirm')).toBeDisabled();
});

test('a program administrator sees a group link that is already saved as unchanged', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto('/admin/import?type=group_links');
  const header = await page.getByTestId('import-header').inputValue();
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-unchanged-links.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\nKiến thức Computer Science (A): bắt buộc,CS160\n`),
  });
  await page.getByTestId('import-preview').click();

  await expect(page.getByTestId('import-row')).toHaveAttribute('data-action', 'no_op');
  await expect(page.getByTestId('import-summary')).toHaveText('0 new · 0 changed · 1 unchanged');
  await expect(page.getByTestId('import-nothing')).toBeVisible();
  await expect(page.getByTestId('import-confirm')).toBeDisabled();
});
