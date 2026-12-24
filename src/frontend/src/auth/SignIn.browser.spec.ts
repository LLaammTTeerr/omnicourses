import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import { createMemoryHistory, type Router } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { SHARING_MESSAGES } from '../sharing/messages.js';
import { PLANNER_MESSAGES } from '../plans/messages.js';
import { listItem } from '../plans/testing/fixtures.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { createAppRouter } from '../router.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { HEALTHY } from '../testing/health.js';
import { HOME_SIGNED_IN } from './redirect.js';
import { SESSION_STORAGE_KEY } from './store.js';
import { authResult } from './testing/fixtures.js';
import { AUTH_MESSAGES } from './messages.js';

const EMAIL = 'zz-student@example.com';
const PASSWORD = 'zz-password-1';
const UNAUTHORIZED = status(401, { statusCode: 401, code: 'unauthorized', message: 'Unauthorized' });
const INVALID_CREDENTIALS = status(401, { statusCode: 401, code: 'invalid_credentials', message: 'Invalid email or password' });

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = host = undefined;
});

async function open(path: string, routes: Record<string, unknown>): Promise<Router> {
  mockApi({ 'GET /health': HEALTHY, 'GET /users/me/onboarding': onboarding(), 'GET /admin/grants': { programs: [], permissions: [] }, 'GET /notifications/unread-count': { unread: 0 }, ...routes });
  const router = createAppRouter(createMemoryHistory());
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  await router.push(path);
  await router.isReady();
  return router;
}

async function signIn(email: string, password: string): Promise<void> {
  await page.getByLabelText('Email').fill(email);
  await page.getByLabelText('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}

const heading = (name: string) => page.getByRole('heading', { level: 1, name });
const formLook = () => {
  const form = document.querySelector('form')!;
  const label = getComputedStyle(form.querySelector('.field > label')!);
  const lead = getComputedStyle(document.querySelector('h1 + p')!);
  return { gap: getComputedStyle(form).rowGap, labelWeight: label.fontWeight, labelSize: label.fontSize, leadMargin: lead.marginTop };
};

describe('signing in (UC-01)', () => {
  it('spaces the sign-up form as the sign-in form', async () => {
    const router = await open('/sign-in', {});
    await expect.element(heading(AUTH_MESSAGES.vi.signInTitle)).toBeVisible();
    const signInLook = formLook();
    expect(signInLook).toEqual({ gap: '14px', labelWeight: '650', labelSize: '13.5px', leadMargin: '8px' });

    await router.push('/sign-up');
    await expect.element(heading(AUTH_MESSAGES.vi.signUpTitle)).toBeVisible();
    expect(formLook()).toEqual(signInLook);
  });

  it('lines the consent error up with the text of the consent', async () => {
    await open('/sign-up', {});
    await page.getByRole('button', { name: AUTH_MESSAGES.vi.signUp }).click();
    await expect.element(page.getByText(AUTH_MESSAGES.vi.consentRequired)).toBeVisible();
    const leftOf = (id: string) => document.getElementById(id)!.getBoundingClientRect().left;
    expect(leftOf('sign-up-consent-error')).toBe(leftOf('sign-up-consent-detail'));
  });

  it('signs in with a valid email and password, keeps the session and opens the dashboard', async () => {
    let sent: unknown;
    const router = await open('/sign-in', {
      'POST /auth/sign-in': (init: RequestInit) => {
        sent = sentBody(init);
        return Response.json(authResult());
      },
      'GET /users/me/audit': degreeAudit(),
    });
    await expect.element(heading('Chào mừng trở lại.')).toBeVisible();

    await signIn(`  ${EMAIL} `, PASSWORD);
    await expect.element(heading('Tổng quan')).toBeVisible();
    expect(sent).toEqual({ email: EMAIL, password: PASSWORD });
    expect(router.currentRoute.value.fullPath).toBe(HOME_SIGNED_IN);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-token');
    expect(document.querySelector('[data-test="restored-account"] a')).toBeNull();
  });

  it.each([
    { lang: 'vi', dashboard: 'Tổng quan', cancelled: 'Việc xóa tài khoản đã được hủy.', turnedOff: 'Các liên kết chia sẻ kế hoạch trước đây đã bị tắt.', action: 'Chọn kế hoạch để chia sẻ lại' },
    { lang: 'en', dashboard: 'Dashboard', cancelled: 'Your account deletion was cancelled.', turnedOff: 'Your previous plan share links were turned off.', action: 'Choose a plan to share again' },
  ] as const)('explains the restored account and opens sharing for a chosen plan in $lang', async ({ lang, dashboard, cancelled, turnedOff, action }) => {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    const plan = listItem({ name: 'Synthetic plan' });
    const router = await open('/sign-in', {
      'POST /auth/sign-in': authResult({ accountRestored: true }),
      'GET /users/me/audit': degreeAudit(),
      'GET /plans': { plans: [plan] },
      'GET /notifications': { notifications: [], nextBefore: null },
      'GET /academic-calendar': { events: [] },
      [`GET /plans/${plan.id}/share`]: { share: null },
    });
    await page.getByLabelText(AUTH_MESSAGES[lang].email).fill(EMAIL);
    await page.getByLabelText(AUTH_MESSAGES[lang].password).fill(PASSWORD);
    await page.getByRole('button', { name: AUTH_MESSAGES[lang].signIn }).click();
    await expect.element(heading(dashboard)).toBeVisible();
    await expect.element(page.getByText(cancelled, { exact: true })).toBeVisible();
    const announcement = document.querySelector('[data-test="restored-account"] [role="status"]');
    expect(announcement?.textContent).toContain(turnedOff);
    await page.getByRole('link', { name: action }).click();
    await expect.poll(() => router.currentRoute.value.name, { timeout: 10_000 }).toBe('plan-list');
    await page.getByRole('button', { name: PLANNER_MESSAGES[lang].share, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect.element(dialog.getByText(SHARING_MESSAGES[lang].dialogLead(plan.name), { exact: true })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: SHARING_MESSAGES[lang].createLink })).toBeVisible();
    await dialog.getByRole('button', { name: SHARING_MESSAGES[lang].close, exact: true }).first().click();
    await router.push('/dashboard');
    await expect.element(heading(dashboard)).toBeVisible();
    expect(document.querySelector('[data-test="restored-account"] a')).toBeNull();
  });

  it('says a wrong password is wrong on a 401, without saying which field, and stays signed out', async () => {
    const router = await open('/sign-in', { 'POST /auth/sign-in': INVALID_CREDENTIALS });
    await signIn(EMAIL, 'zz-wrong-password');

    const alert = page.getByRole('alert');
    await expect.element(alert).toHaveTextContent(AUTH_MESSAGES.vi.wrongCredentials);
    expect(router.currentRoute.value.name).toBe('sign-in');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    await expect.element(page.getByLabelText('Email')).toHaveValue(EMAIL);
    await expect.element(page.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled();
  });

  it('on a 401 from a private page, says the session ended, and signing in again goes back', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
    let transcriptCalls = 0;
    const router = await open('/transcript', {
      'POST /auth/refresh': () => Response.json(authResult({ token: 'zz-saved' })),
      'GET /users/me/transcript': () => (transcriptCalls++ === 0 ? UNAUTHORIZED() : Response.json({ rows: [] })),
      'POST /auth/sign-in': () => Response.json(authResult()),
    });
    await expect.element(heading('Chào mừng trở lại.')).toBeVisible();
    await expect.element(page.getByRole('status').filter({ hasText: 'Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.' })).toBeInTheDocument();
    expect(router.currentRoute.value.fullPath).toBe('/sign-in?redirect=/transcript');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();

    await signIn(EMAIL, PASSWORD);
    await expect.element(heading('Bảng điểm')).toBeVisible();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-token');
  });
});
