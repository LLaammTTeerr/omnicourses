import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { makeAdmin } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

const CATALOG = '/admin/catalog';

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
  const errors = page.getByTestId('import-error');
  await expect(errors.first()).toBeVisible();
  for (const error of await errors.all()) {
    await expect(error).toContainText('Record 2');
    await expect(error).toHaveAttribute('data-field', 'credits');
  }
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
