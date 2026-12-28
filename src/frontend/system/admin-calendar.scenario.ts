import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { makeAdmin } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';

const CALENDAR = '/admin/calendar';
const YEARS_AHEAD_OFFERED = 4;
const FIXTURE_YEAR = new Date().getFullYear() + YEARS_AHEAD_OFFERED;
const FIRST_DAY = `${FIXTURE_YEAR}-10-15`;
const LAST_DAY = `${FIXTURE_YEAR}-10-16`;
const LAST_DAY_SHOWN = `16 Oct ${FIXTURE_YEAR}`;
const ONE_DAY_ONLY = '';

async function openNewDate(page: Page, title: string) {
  await makeAdmin(page, 'program_admin');
  await page.goto(CALENDAR);
  await page.getByTestId('add-event').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Vietnamese title').fill(title);
  await dialog.getByTestId('event-kind-input').click();
  await dialog.getByRole('option', { name: 'Other', exact: true }).click();
  await dialog.getByTestId('event-academicYear').click();
  await dialog.getByRole('option', { name: `${FIXTURE_YEAR}–${FIXTURE_YEAR + 1}`, exact: true }).click();
  await dialog.getByLabel('First day').fill(FIRST_DAY);
  return dialog;
}

test('a program administrator adds, updates and removes a school date', async ({ page }) => {
  test.slow();
  const title = `PA5 school date ${randomUUID()}`;
  const dialog = await openNewDate(page, title);
  await dialog.getByTestId('dialog-save').click();
  const row = page.getByTestId('event-row').filter({ hasText: title });
  await expect(row).toBeVisible();

  await row.getByTestId('event-edit').click();
  await expect(dialog.getByLabel('Last day')).toHaveValue(ONE_DAY_ONLY);
  await dialog.getByLabel('Last day').fill(LAST_DAY);
  await dialog.getByLabel('English title').fill(`${title} edited`);
  await dialog.getByTestId('dialog-save').click();
  await expect(row).toContainText(`${title} edited`);

  await page.reload();
  await row.getByTestId('event-edit').click();
  await expect(dialog.getByLabel('Last day')).toHaveValue(LAST_DAY_SHOWN);
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await row.getByTestId('event-delete').click();
  await page.getByTestId('confirm-yes').click();
  await expect(row).toHaveCount(0);
});

test('a program administrator is told when a school date ends before it begins', async ({ page }) => {
  const title = `PA5 invalid date ${randomUUID()}`;
  const dialog = await openNewDate(page, title);
  await dialog.getByLabel('Last day').fill(`${FIXTURE_YEAR}-10-14`);
  await dialog.getByTestId('dialog-save').click();
  await expect(dialog.getByLabel('Last day')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByText(/must not be before the first day/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByTestId('event-row').filter({ hasText: title })).toHaveCount(0);
});
