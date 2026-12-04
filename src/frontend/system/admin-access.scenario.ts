import { createAccessRecipient, findAccessAccount, makeAdmin, removeFixtureAccount } from './admin-journeys.ts';
import { expect, test } from './fixtures.ts';
import { signUpAndOnboard } from './journeys.ts';

test.describe.configure({ mode: 'default' });

const ACCESS = '/admin/access';
let managerId: string | undefined;

test.afterEach(async () => {
  if (managerId) await removeFixtureAccount(managerId);
  managerId = undefined;
});

test('an access manager finds their own account after recovering an abandoned bootstrap grant', async ({ page }) => {
  const abandonedPage = await page.context().newPage();
  const abandoned = await makeAdmin(abandonedPage, 'access_manager');
  await abandonedPage.close();
  try {
    managerId = await makeAdmin(page, 'access_manager');
    await page.goto(ACCESS);
    await findAccessAccount(page, managerId);
    await expect(page.getByTestId('access-own')).toBeVisible();
    await expect(page.getByTestId('access-global-access_manager')).toHaveAttribute('data-state', 'held');
  } finally {
    await removeFixtureAccount(abandoned);
  }
});

test('an access manager grants a student administration of APCS', async ({ page }) => {
  managerId = await makeAdmin(page, 'access_manager');
  const recipient = await createAccessRecipient(page);
  await page.goto(ACCESS);
  await findAccessAccount(page, recipient);
  await page.getByTestId('access-program').click();
  await page.getByRole('option', { name: /^APCS/ }).click();
  await page.getByRole('button', { name: 'Grant program administrator' }).click();
  await expect(page.getByTestId('access-program-grant')).toContainText('APCS');
});

test('an access manager revokes a previously granted catalog permission', async ({ page }) => {
  managerId = await makeAdmin(page, 'access_manager');
  const recipient = await createAccessRecipient(page);
  await page.goto(ACCESS);
  await findAccessAccount(page, recipient);
  await page.getByTestId('access-grant-catalog_maintainer').click();
  const grant = page.getByTestId('access-global-catalog_maintainer');
  await expect(grant).toHaveAttribute('data-state', 'held');
  await page.getByTestId('access-revoke-catalog_maintainer').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Revoke' }).click();
  await expect(grant).toHaveAttribute('data-state', 'not-held');
});

test('the only access manager cannot revoke their own access grant', async ({ page }) => {
  managerId = await makeAdmin(page, 'access_manager');
  await page.goto(ACCESS);
  await findAccessAccount(page, managerId);
  await page.getByTestId('access-revoke-access_manager').click();
  const confirmation = page.getByRole('alertdialog');
  await confirmation.getByRole('button', { name: 'Revoke' }).click();
  await expect(confirmation).toContainText(/last|only/i);
  await expect(page.getByTestId('access-global-access_manager')).toHaveAttribute('data-state', 'held');
});

test('a student without a grant cannot manage administration access', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.goto(ACCESS);
  await expect(page.getByTestId('admin-no-permission')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find', exact: true })).toHaveCount(0);
});

test('an access manager creates a program and opens its first cohort editor after granting access', async ({ page }) => {
  managerId = await makeAdmin(page, 'access_manager');
  const code = `PA5-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  await page.goto(ACCESS);
  await page.getByRole('button', { name: 'Add a program' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Program code').fill(code);
  await dialog.getByLabel('Vietnamese name').fill('Synthetic PA5 program');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(`Created the program ${code}.`, { exact: false })).toBeVisible();
  await findAccessAccount(page, managerId);
  await page.getByTestId('access-program').click();
  await page.getByRole('option', { name: new RegExp(`^${code}`) }).click();
  await page.getByRole('button', { name: 'Grant program administrator' }).click();
  await expect(page.getByTestId('access-program-grant')).toContainText(code);
  await page.goto('/admin/curriculum');
  await page.getByRole('button', { name: 'Add a cohort' }).click();
  await dialog.getByLabel('Year of entry').fill('2026');
  await dialog.getByLabel("Code of the cohort's curriculum").fill(`${code}-2026`);
  await dialog.getByLabel('Vietnamese name').fill('Synthetic PA5 cohort');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('no-groups')).toBeVisible();
});
