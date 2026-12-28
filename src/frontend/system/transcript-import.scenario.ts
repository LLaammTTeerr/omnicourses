import { expect, test } from './fixtures.ts';
import { degreeAuditLink, editSavedTranscript, importTranscript, PASSED_COURSE, previewTranscript, saveTranscript, signUpAndOnboard } from './journeys.ts';

test.beforeEach(async ({ page }) => {
  await signUpAndOnboard(page);
});

test('a student reviews a pasted grades table and saves it', async ({ page }) => {
  await importTranscript(page);
  await page.reload();
  await editSavedTranscript(page);
  await expect(page.getByLabel(/^Code, row 1/)).toHaveValue('CS251');
});

test('a student cancels a preview without adding rows', async ({ page }) => {
  await previewTranscript(page, PASSED_COURSE);
  await expect(page.getByTestId('paste-preview-row')).toContainText('CS251');
  await page.getByTestId('paste-cancel').click();
  await expect(page.getByText('No courses yet')).toBeVisible();
});

test('a student sees an invalid grade and cannot load the pasted row', async ({ page }) => {
  await previewTranscript(page, PASSED_COURSE.replace('8.7', '11'));
  await expect(page.getByTestId('paste-error')).toContainText('invalid grade');
  await expect(page.getByTestId('paste-append')).toBeDisabled();
});

test('a student corrects a saved grade and sees the new grade after reloading', async ({ page }) => {
  await importTranscript(page);
  const grade = page.getByLabel(/^Grade \(out of 10\), row 1/);
  await editSavedTranscript(page);
  await grade.fill('9.1');
  await expect(page.getByTestId('diff-summary')).toContainText('1 changed');
  await saveTranscript(page);
  await page.reload();
  await editSavedTranscript(page);
  await expect(grade).toHaveValue('9.1');
});

test('a student keeps unfinished rows by declining the leave warning', async ({ page }) => {
  await page.goto('/transcript');
  await page.getByRole('button', { name: 'Add row' }).click();
  await degreeAuditLink(page).click();
  const warning = page.getByRole('alertdialog', { name: 'Discard your unsaved changes?' });
  await expect(warning).toBeVisible();
  await warning.getByRole('button', { name: 'Stay' }).click();
  await expect(page).toHaveURL('/transcript');
  await expect(page.getByTestId('row-0')).toBeVisible();
});

test('a student manually enters and saves a passing result', async ({ page }) => {
  await page.goto('/transcript');
  await page.getByRole('button', { name: 'Add row' }).click();
  await page.getByLabel(/^Code, row 1/).fill('PA5MANUAL');
  await page.getByLabel(/^Course, row 1/).fill('Synthetic manual entry');
  await page.getByLabel(/^Credits, row 1/).fill('3');
  await page.getByLabel(/^Term, row 1/).click();
  await page.getByRole('option', { name: /2024/ }).first().click();
  await page.getByLabel(/^Result, row 1/).click();
  await page.getByRole('option', { name: 'Pass', exact: true }).click();
  await saveTranscript(page);
  await page.reload();
  await editSavedTranscript(page);
  await expect(page.getByLabel(/^Course, row 1/)).toHaveValue('Synthetic manual entry');
});

test('a student replaces saved rows with a revised grades table', async ({ page }) => {
  await importTranscript(page);
  await previewTranscript(page, '2024-2 | CS252 | Synthetic replacement course | 4 | 8.2');
  await page.getByTestId('paste-replace').click();
  await expect(page.getByTestId('diff-summary')).toHaveText('+1 added / ~0 changed / -1 removed');
  await saveTranscript(page);
  await page.reload();
  await editSavedTranscript(page);
  await expect(page.getByLabel(/^Code, row 1/)).toHaveValue('CS252');
  await expect(page.getByTestId('row-1')).toHaveCount(0);
});

test('a student can review a pasted table with separate term, result and grade columns', async ({ page }) => {
  await previewTranscript(page, 'Year;Term;Code;Course;Credits;Result;Grade\n2024;Term 1;PA5TAB;Synthetic course;3;Graded;8,2\n2024;Term 2;PA5PASS;Synthetic pass;2;Pass;\n2024;Term 2;PA5EXEMPT;Synthetic exemption;1;Exempt;');
  await expect(page.getByTestId('paste-preview-row')).toHaveCount(3);
  await page.getByTestId('paste-append').click();
  await saveTranscript(page);
  await editSavedTranscript(page);
  await expect(page.getByTestId('row-2')).toContainText('Exempt');
});

test('a student chooses a transcript result with the keyboard and can back out of another selection', async ({ page }) => {
  await page.goto('/transcript');
  await page.getByRole('button', { name: 'Add row' }).click();
  const result = page.getByRole('combobox', { name: /^Result, row 1/ });
  await result.press('Home');
  await result.press('p');
  await result.press('Enter');
  await expect(result).toContainText('Pass');
  await result.press('ArrowDown');
  await result.press('End');
  await result.press('ArrowUp');
  await result.press('Escape');
  await expect(result).toContainText('Pass');
  await expect(result).toHaveAttribute('aria-expanded', 'false');
});
