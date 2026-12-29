import type { Page } from '@playwright/test';
import { API_URL } from './environment.mjs';
import { expect, test } from './fixtures.ts';
import { signIn, signOut, signUpAndOnboard } from './journeys.ts';

const SESSION_STORAGE_KEY = 'omnicourse.session';
const REFRESH = 'POST /auth/refresh';
const ONBOARDING = 'GET /users/me/onboarding';
const AUDIT = 'GET /users/me/audit';

function apiCallsOf(page: Page): string[] {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(API_URL)) calls.push(`${request.method()} ${new URL(request.url()).pathname.slice(new URL(API_URL).pathname.length)}`);
  });
  return calls;
}

const savedToken = (page: Page) => page.evaluate((key) => sessionStorage.getItem(key), SESSION_STORAGE_KEY);

test('a reload shows the dashboard from the saved session, then renews the session', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  const before = await savedToken(page);
  const calls = apiCallsOf(page);
  const renewed = page.waitForResponse((response) => response.request().method() === 'POST' && response.url() === `${API_URL}/auth/refresh`);

  await page.reload();
  await expect(page.getByTestId('who')).toContainText(account.displayName);
  expect((await renewed).status()).toBe(200);

  expect(calls).toContain(AUDIT);
  expect(calls.indexOf(REFRESH)).toBeGreaterThan(calls.indexOf(AUDIT));
  expect(calls).not.toContain(ONBOARDING);
  await expect.poll(() => savedToken(page)).not.toBe(before);

  await page.reload();
  await expect(page.getByTestId('who')).toContainText(account.displayName);
});

test('signing in opens the dashboard without asking for the onboarding answers again', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await signOut(page);
  const calls = apiCallsOf(page);

  await signIn(page, account);
  await expect(page.getByTestId('who')).toContainText(account.displayName);
  expect(calls).toContain(AUDIT);
  expect(calls).not.toContain(ONBOARDING);
  expect(calls).not.toContain(REFRESH);
});

test('a student whose saved session has ended is sent to sign-in after a reload', async ({ page, request }) => {
  await signUpAndOnboard(page);
  const ended = await request.post(`${API_URL}/auth/sign-out`, { headers: { Authorization: `Bearer ${await savedToken(page)}` } });
  expect(ended.status()).toBe(204);

  await page.reload();
  await expect(page).toHaveURL('/sign-in?redirect=/dashboard');
  await expect(page.getByText('Your session has ended')).toBeVisible();
  expect(await savedToken(page)).toBeNull();
});

test('a student who opens another page while the session is being renewed stays signed in', async ({ page }) => {
  const account = await signUpAndOnboard(page);
  await page.goto('/transcript');
  let answerLost = () => {};
  const lost = new Promise<void>((resolve) => (answerLost = resolve));
  await page.route(
    `${API_URL}/auth/refresh`,
    async (route) => {
      await route.fetch();
      answerLost();
    },
    { times: 1 },
  );
  await page.reload();
  await lost;
  const renewed = page.waitForResponse((response) => response.request().method() === 'POST' && response.url() === `${API_URL}/auth/refresh`);
  await page.goto('/dashboard');
  expect((await renewed).status()).toBe(200);
  await expect(page).toHaveURL('/dashboard');
  await expect(page.getByTestId('who')).toContainText(account.displayName);
});
