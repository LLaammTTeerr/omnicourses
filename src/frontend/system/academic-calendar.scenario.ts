import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { makeAdmin } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';

const CALENDAR = '/admin/calendar';

const uniqueTitle = () => `PA5 school date ${randomUUID().slice(0, 8)}`;

async function deleteSchoolDates(page: Page, title: string): Promise<void> {
  await page.goto(CALENDAR);
  await expect(page.getByTestId('add-event')).toBeVisible();
  const rows = page.getByTestId('event-row').filter({ hasText: title });
  for (let left = await rows.count(); left > 0; left -= 1) {
    await rows.first().getByTestId('event-delete').click();
    await page.getByTestId('confirm-dialog').getByTestId('confirm-yes').click();
    await expect(rows).toHaveCount(left - 1);
  }
}

test('a program administrator adds, edits and deletes a school date', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CALENDAR);
  const title = uniqueTitle();
  const edited = `${title} edited`;
  try {
    await page.getByTestId('add-event').click();
    const dialog = page.getByTestId('calendar-event-dialog');
    await dialog.getByLabel('Vietnamese title').fill(title);
    await dialog.getByLabel('English title').fill(title);
    await dialog.getByLabel('Kind').selectOption('registration');
    await dialog.getByLabel('Term').selectOption('1');
    await dialog.getByLabel('Academic year start').fill('2026');
    await dialog.getByLabel('First day').fill('2026-09-01');
    await dialog.getByLabel('Last day').fill('2026-09-05');
    await dialog.getByTestId('dialog-save').click();

    await expect(page.getByTestId('toast')).toContainText(`Added the school date “${title}”`);
    const row = page.getByTestId('event-row').filter({ hasText: title });
    await expect(row).toBeVisible();
    await expect(row.getByTestId('event-dates')).toHaveAttribute('data-starts-on', '2026-09-01');
    await expect(row.getByTestId('event-dates')).toHaveAttribute('data-ends-on', '2026-09-05');

    await row.getByTestId('event-edit').click();
    await expect(dialog.getByRole('heading')).toContainText(`Edit the school date ${title}`);
    await dialog.getByLabel('Vietnamese title').fill(edited);
    await dialog.getByLabel('English title').fill(edited);
    await dialog.getByLabel('Last day').fill('2026-09-12');
    await dialog.getByTestId('dialog-save').click();

    await expect(page.getByTestId('toast')).toContainText(`Saved the school date “${edited}”`);
    const editedRow = page.getByTestId('event-row').filter({ hasText: edited });
    await expect(editedRow.getByTestId('event-dates')).toHaveAttribute('data-ends-on', '2026-09-12');

    await editedRow.getByTestId('event-delete').click();
    const confirm = page.getByTestId('confirm-dialog');
    await expect(confirm).toContainText(`The school date “${edited}” will be deleted`);
    await confirm.getByTestId('confirm-yes').click();

    await expect(page.getByTestId('toast')).toContainText(`Deleted the school date “${edited}”`);
    await expect(page.getByTestId('event-row').filter({ hasText: edited })).toHaveCount(0);
  } finally {
    await deleteSchoolDates(page, title);
  }
});

test("a program administrator sees why a school date's dates are refused", async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto(CALENDAR);
  const title = uniqueTitle();

  await page.getByTestId('add-event').click();
  const dialog = page.getByTestId('calendar-event-dialog');
  await dialog.getByLabel('Vietnamese title').fill(title);
  await dialog.getByLabel('Kind').selectOption('holiday');
  await dialog.getByLabel('Academic year start').fill('2026');
  await dialog.getByLabel('First day').fill('2026-09-10');
  await dialog.getByLabel('Last day').fill('2026-09-01');
  await dialog.getByTestId('dialog-save').click();

  await expect(dialog.locator('[data-test="field-error"][data-field="calendar-endsOn-error"]')).toContainText(
    'Last day (2026-09-01) must not be before the first day (2026-09-10)',
  );

  await dialog.getByLabel('First day').fill('2030-01-01');
  await dialog.getByLabel('Last day').fill('');
  await dialog.getByTestId('dialog-save').click();

  await expect(dialog.locator('[data-test="field-error"][data-field="calendar-startsOn-error"]')).toContainText(
    'First day (2030-01-01) is outside the academic year 2026–2027',
  );
  await dialog.getByTestId('dialog-cancel').click();
  await expect(page.getByTestId('event-row').filter({ hasText: title })).toHaveCount(0);
});
