import { randomUUID } from 'node:crypto';
import { addFixtureCourse, makeAdmin, openGroupOnPhone } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';

test('a program administrator validates options and saves then clears a registration rule for a synthetic course', async ({ page }) => {
  test.slow();
  await makeAdmin(page, 'program_admin');
  const code = await addFixtureCourse();
  const name = `PA5 registration group ${randomUUID()}`;
  await page.goto('/admin/curriculum');

  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill(name);
  await page.getByRole('radio', { name: 'Elective' }).check();
  await page.getByTestId('dialog-save').click();
  await openGroupOnPhone(page, name);
  const panel = page.getByTestId('group-panel');
  await expect(panel.getByRole('heading', { name: `${name} · 0 courses` })).toBeVisible();
  await panel.getByLabel('Course code').fill(code);
  await panel.getByTestId('link-submit').click();
  const course = panel.getByTestId('course-row').filter({ hasText: code });
  await expect(course).toBeVisible();

  await panel.getByTestId('edit-options').click();
  const options = page.getByTestId('options-dialog');
  await options.getByTestId('options-codes').fill('PA5UNLINKED');
  await options.getByTestId('dialog-save').click();
  await expect(options.getByTestId('options-codes')).toHaveAttribute('aria-invalid', 'true');
  await options.getByTestId('options-codes').fill(code);
  await options.getByTestId('dialog-save').click();
  await expect(panel.getByTestId('group-option')).toContainText(code);

  await course.getByTestId('course-open').click();
  const drawer = page.getByTestId('course-drawer');
  await drawer.getByTestId('edit-registration').click();
  const rule = page.getByTestId('registration-dialog');
  await rule.getByTestId('directly-after').fill(code);
  await rule.getByTestId('dialog-save').click();
  await expect(rule.getByText(/right after itself/)).toBeVisible();
  await rule.getByTestId('directly-after').clear();
  await rule.getByTestId('has-earliest').check();
  await rule.getByTestId('year-of-study').fill('2');
  await rule.getByTestId('earliest-term').click();
  await rule.getByRole('option', { name: 'Term 1', exact: true }).click();
  await rule.getByTestId('dialog-save').click();
  await expect(course.getByTestId('registration-rule')).toHaveAttribute('data-state', 'recorded');

  await drawer.getByTestId('edit-registration').click();
  await expect(rule.getByTestId('year-of-study')).toHaveValue('2');
  await rule.getByTestId('has-earliest').uncheck();
  await rule.getByTestId('dialog-save').click();
  await expect(course.getByTestId('registration-rule')).toHaveAttribute('data-state', 'none');
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await panel.getByTestId('edit-options').click();
  await options.getByTestId('options-codes').clear();
  await options.getByTestId('dialog-save').click();
  await expect(panel.getByTestId('group-options')).toHaveAttribute('data-state', 'none');
  await course.getByTestId('unlink-course').click();
  await page.getByTestId('confirm-yes').click();
  await expect(course).toHaveCount(0);
  await page.getByRole('button', { name: `Delete the group ${name}` }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByRole('rowheader', { name, exact: true })).toHaveCount(0);
});
