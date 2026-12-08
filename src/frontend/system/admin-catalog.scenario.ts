import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { makeAdmin } from './admin-journeys.ts';
import { API_URL } from './environment.mjs';
import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

const CATALOG = '/admin/catalog';
const SESSION_STORAGE_KEY = 'omnicourse.session';
const ONE_MIB = 1024 * 1024;

async function sessionToken(page: Page): Promise<string> {
  const token = await page.evaluate((key) => sessionStorage.getItem(key), SESSION_STORAGE_KEY);
  expect(token).toBeTruthy();
  return token!;
}

async function changeCourseByApi(page: Page, code: string, nameVi: string): Promise<void> {
  const response = await page.request.patch(`${API_URL}/admin/catalog/courses/${code}`, {
    headers: { Authorization: `Bearer ${await sessionToken(page)}` },
    data: { nameVi },
  });
  expect(response.ok()).toBe(true);
}

async function deleteCourseByApi(page: Page, code: string): Promise<void> {
  const response = await page.request.delete(`${API_URL}/admin/catalog/courses/${code}`, {
    headers: { Authorization: `Bearer ${await sessionToken(page)}` },
  });
  expect(response.ok()).toBe(true);
}

async function createCatalogCourse(page: Page): Promise<string> {
  const code = `PA5${randomUUID().slice(0, 8).toUpperCase()}`;
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Course code').fill(code);
  await page.getByLabel('Vietnamese name').fill('Synthetic PA5 course');
  await page.getByRole('dialog').getByLabel('Credits', { exact: true }).fill('3');
  await page.getByTestId('dialog-save').click();
  await expect(page.getByTestId('catalog-course')).toContainText(code);
  return code;
}

test('a catalog maintainer adds a course and finds it by code after reloading', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  const code = await createCatalogCourse(page);
  await page.reload();
  await page.getByLabel('Course code').fill(code);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(page.getByTestId('catalog-name')).toHaveText('Synthetic PA5 course');
});

test('a catalog maintainer updates the English title of a synthetic course', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  const code = await createCatalogCourse(page);
  await page.getByRole('button', { name: `Edit the course ${code}` }).click();
  await page.getByLabel('English name').fill('Revised synthetic title');
  await page.getByTestId('dialog-save').click();
  await expect(page.getByTestId('catalog-name-en')).toHaveText('Revised synthetic title');
});

test('a catalog maintainer sees a validation error for a malformed course code', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  const code = page.getByRole('dialog').getByLabel('Course code');
  await code.fill('PA5!');
  await page.getByLabel('Vietnamese name').fill('Synthetic PA5 course');
  await page.getByRole('dialog').getByLabel('Credits', { exact: true }).fill('3');
  await page.getByTestId('dialog-save').click();
  await expect(page.getByRole('dialog').getByText(/is not a course code/)).toBeVisible();
});

test('a catalog maintainer reviews the impact of editing a shared course', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  await page.getByLabel('Course code').fill('CS251');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.getByRole('button', { name: 'Edit the course CS251' }).click();
  await page.getByLabel('English name').fill('Synthetic proposed title');
  await page.getByTestId('dialog-save').click();
  await expect(page.getByTestId('impact-curriculum').first()).toContainText('APCS');
  await page.getByTestId('dialog-cancel').click();
  await expect(page.getByTestId('catalog-name-en')).not.toHaveText('Synthetic proposed title');
});

test('a student without a grant cannot open the course catalog editor', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto(CATALOG);
  await expect(page.getByTestId('admin-no-permission')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add course', exact: true })).toHaveCount(0);
});

test('a catalog maintainer previews and confirms a CSV of new synthetic courses', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  const code = `PA5${randomUUID().slice(0, 8).toUpperCase()}`;
  await page.goto('/admin/import?type=catalog_courses');
  const header = await page.getByTestId('import-header').inputValue();
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-courses.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\n${code},Synthetic CSV course,Synthetic CSV course,3,30,0,0,0\n`),
  });
  await page.getByTestId('import-preview').click();
  await expect(page.getByTestId('import-row')).toContainText(code);
  await page.getByTestId('import-confirm').click();
  await expect(page.getByTestId('import-confirm')).toHaveCount(0);
  await page.goto(CATALOG);
  await page.getByLabel('Course code').fill(code);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(page.getByTestId('catalog-name')).toHaveText('Synthetic CSV course');
  await page.getByRole('button', { name: `Delete the course ${code}` }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('catalog-course')).toHaveCount(0);
});

test('a catalog maintainer sees which CSV record has invalid credits', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto('/admin/import?type=catalog_courses');
  const header = await page.getByTestId('import-header').inputValue();
  await page.getByTestId('import-file').setInputFiles({
    name: 'invalid-synthetic-courses.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\nPA5INVALID,Synthetic course,,minus one,30,0,0,0\n`),
  });
  await page.getByTestId('import-preview').click();
  const error = page.getByTestId('import-error');
  await expect(error).toContainText('Record 2');
  await expect(error).toHaveAttribute('data-field', 'credits');
  await expect(page.getByTestId('import-confirm')).toBeDisabled();
});

test('a catalog maintainer corrects multiple fields after validation refuses a new course', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Course code').fill(`PA5${randomUUID().slice(0, 8).toUpperCase()}`);
  await dialog.getByLabel('Credits', { exact: true }).fill('0');
  await dialog.getByLabel('Theory periods (LT)').fill('1.5');
  await dialog.getByLabel('English name').fill('A'.repeat(256));
  await page.getByTestId('dialog-save').click();
  await expect(dialog.getByLabel('Vietnamese name')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByLabel('English name')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByLabel('Credits', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByLabel('Theory periods (LT)')).toHaveAttribute('aria-invalid', 'true');
  await dialog.getByLabel('Vietnamese name').fill('Synthetic corrected name');
  await dialog.getByLabel('English name').fill('Synthetic corrected name');
  await dialog.getByLabel('Credits', { exact: true }).fill('3');
  await dialog.getByLabel('Theory periods (LT)').fill('30');
  await page.getByTestId('dialog-save').click();
  await expect(page.getByTestId('catalog-name')).toHaveText('Synthetic corrected name');
});

test('a catalog maintainer cannot delete a course a curriculum still uses', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  await page.getByLabel('Course code').fill('CS251');
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.getByRole('button', { name: 'Delete the course CS251' }).click();
  const confirm = page.getByTestId('confirm-dialog');
  await confirm.getByTestId('confirm-yes').click();

  await expect(confirm.getByTestId('admin-problem')).toContainText(
    'This cannot be removed while something still uses it. Nothing was changed. Clear these first:',
  );
  await expect(confirm.getByTestId('admin-problem')).toContainText('the curriculum APCS2024 still uses this course');
  await confirm.getByTestId('confirm-no').click();
  await expect(page.getByTestId('catalog-course')).toContainText('CS251');
});

test('a catalog maintainer sees a stale preview replaced after the course changed', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto(CATALOG);
  const code = await createCatalogCourse(page);
  try {
    await page.goto('/admin/import?type=catalog_courses');
    const header = await page.getByTestId('import-header').inputValue();
    await page.getByTestId('import-file').setInputFiles({
      name: 'synthetic-stale-update.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(`${header}\n${code},Synthetic name from the file,,3,0,0,0,0\n`),
    });
    await page.getByTestId('import-preview').click();
    await expect(page.getByTestId('import-row')).toHaveAttribute('data-action', 'update');
    await expect(page.getByTestId('import-summary')).toContainText('1 changed');

    await changeCourseByApi(page, code, 'Synthetic name changed after the preview');

    await page.getByTestId('import-confirm').click();
    await expect(page.getByTestId('import-changed')).toContainText(
      'The file or the saved data changed since the preview. Nothing was saved. Below is a new preview: review it, then confirm again.',
    );
    await expect(page.getByTestId('import-row')).toHaveAttribute('data-action', 'update');
  } finally {
    await deleteCourseByApi(page, code);
  }
});

test('a catalog maintainer sees a wrong CSV header refused at record 1', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto('/admin/import?type=catalog_courses');
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-wrong-header.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('code,name_vi,name_en,credits\nPA5WRONG,Synthetic course,,3\n'),
  });
  await page.getByTestId('import-preview').click();

  const error = page.getByTestId('import-error');
  await expect(error).toHaveAttribute('data-record', '1');
  await expect(error).toContainText('the header must be exactly:');
  await expect(page.getByTestId('import-confirm')).toBeDisabled();
});

test('a catalog maintainer sees malformed CSV quoting refused with its record', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto('/admin/import?type=catalog_courses');
  const header = await page.getByTestId('import-header').inputValue();
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-malformed-quotes.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\nPA5BROKEN,"Synthetic"name,,3,0,0,0,0\n`),
  });
  await page.getByTestId('import-preview').click();

  const error = page.getByTestId('import-error');
  await expect(error).toHaveAttribute('data-record', '2');
  await expect(error).toContainText('text follows a closing quote');
  await expect(page.getByTestId('import-confirm')).toBeDisabled();
});

test('a catalog maintainer is warned that a CSV is over the size limit before it is sent', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  await page.goto('/admin/import?type=catalog_courses');
  await page.getByTestId('import-file').setInputFiles({
    name: 'synthetic-too-large.csv',
    mimeType: 'text/csv',
    buffer: Buffer.alloc(2 * ONE_MIB, 'a'),
  });

  await expect(page.getByTestId('import-file-problem')).toContainText('over 1 MiB');
  await expect(page.getByTestId('import-preview')).toBeDisabled();
});
