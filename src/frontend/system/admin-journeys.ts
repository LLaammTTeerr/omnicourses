import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import type { Locator, Page } from '@playwright/test';
import pg from 'pg';
import { expect } from './fixtures.ts';
import { API_URL, assertPrivateDatabase, BACKEND_DIR, SYSTEM_DATABASE_URL } from './environment.mjs';
import { signUpAndOnboard, syntheticAccount } from './journeys.ts';

const BOOTSTRAP_EMAIL_PREFIX = 'system-pa5-bootstrap-';
const CATALOG = '/admin/catalog';
const CURRICULUM = '/admin/curriculum';
const ALL_TERM_NUMBERS = [1, 2, 3];
const runFile = promisify(execFile);

async function writeFixture(sql: string, values: string[]): Promise<void> {
  assertPrivateDatabase(SYSTEM_DATABASE_URL);
  const client = new pg.Client({ connectionString: SYSTEM_DATABASE_URL });
  await client.connect();
  try {
    await client.query(sql, values);
  } finally {
    await client.end();
  }
}

async function grantCatalogMaintainer(userId: string): Promise<void> {
  await writeFixture('INSERT INTO global_admin_grants (user_id, permission) VALUES ($1, $2)', [userId, 'catalog_maintainer']);
}

export async function makeAdmin(page: Page, permission: 'program_admin' | 'catalog_maintainer' | 'access_manager'): Promise<string> {
  const account = syntheticAccount();
  if (permission === 'access_manager') account.email = account.email.replace(/^system-/, BOOTSTRAP_EMAIL_PREFIX);
  await signUpAndOnboard(page, account);
  await page.goto('/settings');
  const userId = await page.getByLabel('User ID', { exact: true }).inputValue();
  expect(userId).toMatch(/^[\da-f-]{36}$/i);
  if (permission === 'program_admin') {
    await writeFixture('INSERT INTO program_admin_grants (user_id, program_id) SELECT $1, id FROM programs WHERE code = $2', [userId, 'APCS']);
  } else if (permission === 'catalog_maintainer') {
    await grantCatalogMaintainer(userId);
  } else {
    await writeFixture(
      `DELETE FROM global_admin_grants USING users
       WHERE global_admin_grants.user_id = users.id AND permission = 'access_manager' AND granted_by IS NULL
         AND users.email LIKE $1`,
      [`${BOOTSTRAP_EMAIL_PREFIX}%@example.com`],
    );
    await runFile(process.execPath, ['dist/curriculum-admin/bootstrap-cli.js', '--user-id', userId], {
      cwd: BACKEND_DIR,
      env: { ...process.env, DATABASE_URL: SYSTEM_DATABASE_URL },
    });
  }
  return userId;
}

export async function removeFixtureAccount(userId: string): Promise<void> {
  await writeFixture("DELETE FROM users WHERE id = $1 AND email LIKE 'system-%@example.com'", [userId]);
}

export async function createAccessRecipient(page: Page): Promise<string> {
  const response = await page.request.post(`${API_URL}/auth/sign-up`, {
    data: { ...syntheticAccount(), acceptedTerms: true },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).user.id;
}

export async function findAccessAccount(page: Page, userId: string): Promise<void> {
  await page.getByLabel('User ID', { exact: true }).fill(userId);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await expect(page.getByTestId('access-shown-id')).toHaveText(userId);
}

export async function makeCurriculumEditor(page: Page): Promise<void> {
  await grantCatalogMaintainer(await makeAdmin(page, 'program_admin'));
}

export async function createCatalogCourse(page: Page): Promise<string> {
  const code = `PA5${randomUUID().slice(0, 8).toUpperCase()}`;
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Course code').fill(code);
  await page.getByLabel('Vietnamese name').fill('Synthetic PA5 course');
  await page.getByRole('dialog').getByLabel('Credits', { exact: true }).fill('3');
  await page.getByTestId('dialog-save').click();
  await expect(page.getByTestId('catalog-course')).toContainText(code);
  return code;
}

export async function deleteCatalogCourse(page: Page, code: string): Promise<void> {
  await page.goto(CATALOG);
  await page.getByLabel('Course code').fill(code);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  await page.getByRole('button', { name: `Delete the course ${code}` }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('catalog-course')).toHaveCount(0);
}

export interface SyntheticGroup {
  name: string;
  codes: string[];
}

export async function openGroup(page: Page, name: string): Promise<void> {
  await page.goto(CURRICULUM);
  await page.getByRole('button', { name: `Open the group ${name}` }).click();
}

export function courseRow(page: Page, code: string): Locator {
  return page.getByTestId('group-panel').locator(`[data-test="course-row"][data-course="${code}"]`);
}

export async function addSyntheticGroup(page: Page, courseCount: number): Promise<SyntheticGroup> {
  await page.goto(CATALOG);
  const codes: string[] = [];
  for (let course = 0; course < courseCount; course += 1) codes.push(await createCatalogCourse(page));
  const name = `PA5 group ${randomUUID()}`;
  await page.goto(CURRICULUM);
  await page.getByRole('button', { name: 'Add group' }).click();
  await page.getByLabel('Group name').fill(name);
  await page.getByRole('radio', { name: 'Elective' }).check();
  await page.getByTestId('dialog-save').click();
  await page.getByRole('button', { name: `Open the group ${name}` }).click();
  const panel = page.getByTestId('group-panel');
  for (const code of codes) {
    await panel.getByLabel('Course code').fill(code);
    await panel.getByRole('button', { name: 'Add course to group' }).click();
    await expect(courseRow(page, code)).toBeVisible();
  }
  return { name, codes };
}

export async function saveOfferingTerms(page: Page, code: string, terms: readonly number[]): Promise<void> {
  await courseRow(page, code).getByTestId('edit-terms').click();
  const dialog = page.getByTestId('terms-dialog');
  for (const term of ALL_TERM_NUMBERS) {
    const box = dialog.getByTestId(`term-${term}`);
    if (terms.includes(term)) await box.check();
    else await box.uncheck();
  }
  await dialog.getByTestId('dialog-save').click();
  await expect(dialog).toBeHidden();
}

async function clearPrerequisites(page: Page, code: string): Promise<void> {
  await courseRow(page, code).getByTestId('edit-prerequisites').click();
  const dialog = page.getByTestId('prerequisites-dialog');
  await dialog.getByRole('radio', { name: 'Not recorded (unknown)', exact: true }).check();
  await dialog.getByTestId('dialog-save').click();
  await expect(dialog).toBeHidden();
}

export async function removeSyntheticGroup(page: Page, group: SyntheticGroup): Promise<void> {
  await openGroup(page, group.name);
  for (const code of group.codes) {
    await saveOfferingTerms(page, code, []);
    await clearPrerequisites(page, code);
  }
  for (const code of group.codes) {
    await page.getByTestId('group-panel').getByRole('button', { name: `Remove ${code} from the group` }).click();
    await page.getByTestId('confirm-yes').click();
    await expect(courseRow(page, code)).toHaveCount(0);
  }
  await page.getByRole('button', { name: `Delete the group ${group.name}` }).click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByRole('rowheader', { name: group.name, exact: true })).toHaveCount(0);
}
