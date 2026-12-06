import { expect, test } from './fixtures.ts';
import { atPath } from './journeys.ts';

const GUIDE = '/guides/zz-six-months';
const FRESH_GUIDE = '/guides/zz-fresh';
const STALE_GUIDE = '/guides/zz-six-months-and-a-day';

test('a signed-out visitor browses the school task guides', async ({ page }) => {
  await page.goto('/guides');
  await expect(page).toHaveURL(atPath('/guides'));
  await expect(page.getByRole('link', { name: 'Test guide zz-six-months', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Test guide zz-draft', exact: true })).toHaveCount(0);
});

test('a visitor sees no matches after searching for an unknown task', async ({ page }) => {
  await page.goto('/guides');
  await page.getByRole('searchbox').fill('PA5 nonexistent guide');
  await expect(page.getByTestId('no-match')).toBeVisible();
});

test('a visitor opens a guide and reads its steps in order', async ({ page }) => {
  await page.goto('/guides');
  await page.getByRole('link', { name: 'Test guide zz-six-months', exact: true }).click();
  await expect(page.getByTestId('steps').getByRole('listitem')).toHaveText(['Open the test portal.', 'Press “Gửi” (Send).']);
});

test('a visitor sees the guide portal link is set to open in a new tab', async ({ page }) => {
  await page.goto(GUIDE);
  const portal = page.getByTestId('open-portal');
  await expect(portal).toHaveAttribute('href', 'https://example.com/portal/zz-six-months');
  await expect(portal).toHaveAttribute('target', '_blank');
});

test('a visitor sees the out-of-date note on a stale guide', async ({ page }) => {
  await page.goto(FRESH_GUIDE);
  await expect(page.getByRole('heading', { name: 'Test guide zz-fresh' })).toBeVisible();
  await expect(page.getByTestId('out-of-date')).toHaveCount(0);
  await page.goto(STALE_GUIDE);
  await expect(page.getByTestId('out-of-date')).toBeVisible();
});
