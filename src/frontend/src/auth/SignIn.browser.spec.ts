import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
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
  await page.getByLabelText('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
}

const VISIBLE_MOVE_PX = 0.5;
const CLOSE_TO_THE_BUTTON_PX = 24;
type Places = Map<Element, number>;
const motionEnded = () => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
async function places(): Promise<Places> {
  await motionEnded();
  const parts = [...document.querySelectorAll('h1, label, input, form button[type="submit"], .auth-other')];
  return new Map(parts.map((part) => [part, part.getBoundingClientRect().top + window.scrollY]));
}
async function movedSince(before: Places): Promise<string[]> {
  const now = await places();
  return [...before].filter(([part, top]) => Math.abs((now.get(part) ?? Infinity) - top) >= VISIBLE_MOVE_PX).map(([part]) => part.id || part.textContent!);
}
function expectAtTheForm(): void {
  const alert = document.querySelector('form [role="alert"]')!.getBoundingClientRect();
  const submit = document.querySelector('form button[type="submit"]')!.getBoundingClientRect();
  expect(alert.bottom).toBeLessThanOrEqual(submit.top);
  expect(submit.top - alert.bottom).toBeLessThan(CLOSE_TO_THE_BUTTON_PX);
}
const heading = (name: string) => page.getByRole('heading', { level: 1, name });
const formLook = () => {
  const form = document.querySelector('form')!;
  const label = getComputedStyle(form.querySelector('.field > label')!);
  return { gap: getComputedStyle(form).rowGap, labelWeight: label.fontWeight, labelSize: label.fontSize, headToForm: form.getBoundingClientRect().top - document.querySelector('.auth-other')!.getBoundingClientRect().bottom };
};

describe('signing in (UC-01)', () => {
  it('spaces the sign-up form as the sign-in form', async () => {
    const router = await open('/sign-in', {});
    await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();
    const signInLook = formLook();
    expect(signInLook).toMatchObject({ gap: '8px', labelWeight: '600', labelSize: '14px' });

    await router.push('/sign-up');
    await expect.element(heading(AUTH_MESSAGES.vi.signUp)).toBeVisible();
    expect(formLook()).toEqual(signInLook);
  });

  describe.each([[1280, 800], [360, 740]])('at %i px wide', (width, height) => {
    beforeEach(() => page.viewport(width, height));
    afterEach(() => page.viewport(1280, 800));

    it('moves nothing on the sign-in page for an empty submit or any failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const answers = [
        INVALID_CREDENTIALS,
        status(429, { statusCode: 429, code: 'too_many_sign_in_attempts', message: 'locked' }),
        status(429),
        status(400),
        status(503),
      ];
      const messages = (['wrongCredentials', 'accountLocked', 'rateLimited', 'checkFields', 'unreachable'] as const).map((key) => AUTH_MESSAGES.vi[key]);
      let next = 0;
      await open('/sign-in', { 'POST /auth/sign-in': () => answers[next++]!() });
      await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();
      const before = await places();

      await page.getByRole('button', { name: AUTH_MESSAGES.vi.signIn }).click();
      await expect.element(page.getByText(AUTH_MESSAGES.vi.passwordRequired)).toBeVisible();
      expect(await movedSince(before)).toEqual([]);

      for (const message of messages) {
        await signIn(EMAIL, 'zz-wrong-password');
        await expect.element(page.getByRole('alert')).toHaveTextContent(message);
        expect(await movedSince(before), message).toEqual([]);
        expectAtTheForm();
      }
    });

    it('moves nothing in English either, where the messages have other lengths', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      localStorage.setItem(LANG_STORAGE_KEY, 'en');
      const failures = [
        [status(429, { statusCode: 429, code: 'too_many_sign_in_attempts', message: 'locked' }), 'accountLocked'],
        [status(429), 'rateLimited'],
        [status(400), 'checkFields'],
        [status(503), 'unreachable'],
      ] as const;
      let next = 0;
      await open('/sign-up', { 'POST /auth/sign-up': () => failures[next + 1]![0](), 'POST /auth/sign-in': () => failures[next]![0]() });
      await expect.element(heading(AUTH_MESSAGES.en.signUp)).toBeVisible();
      await page.getByLabelText(AUTH_MESSAGES.en.displayName).fill('Test student');
      await page.getByLabelText('Email').fill(EMAIL);
      await page.getByLabelText('Password', { exact: true }).fill(PASSWORD);
      await page.getByRole('checkbox').click();
      const before = await places();
      for (; next + 1 < failures.length; next++) {
        const message = AUTH_MESSAGES.en[failures[next + 1]![1]];
        await page.getByRole('button', { name: AUTH_MESSAGES.en.signUp }).click();
        await expect.element(page.getByRole('alert')).toHaveTextContent(message);
        expect(await movedSince(before), message).toEqual([]);
        expectAtTheForm();
      }
    });

    it('moves nothing on the sign-up page while a password is typed, for an empty submit or a failure', async () => {
      await open('/sign-up', { 'POST /auth/sign-up': status(409, { statusCode: 409, code: 'email_taken', message: 'taken' }) });
      await expect.element(heading(AUTH_MESSAGES.vi.signUp)).toBeVisible();
      const before = await places();
      const submit = page.getByRole('button', { name: AUTH_MESSAGES.vi.signUp });

      await submit.click();
      await expect.element(page.getByText(AUTH_MESSAGES.vi.consentRequired)).toBeVisible();
      expect(await movedSince(before)).toEqual([]);

      for (const password of ['zz', 'zz-password', 'zz-password-123']) {
        await page.getByLabelText('Mật khẩu', { exact: true }).fill(password);
        expect(await movedSince(before), password).toEqual([]);
      }
      await page.getByLabelText(AUTH_MESSAGES.vi.displayName).fill('Sinh viên thử');
      await page.getByLabelText('Email').fill(EMAIL);
      await page.getByRole('checkbox').click();
      await submit.click();
      await expect.element(page.getByRole('alert')).toHaveTextContent(`${AUTH_MESSAGES.vi.emailTaken} ${AUTH_MESSAGES.vi.signIn}`);
      expect(await movedSince(before)).toEqual([]);
    });
  });

  it.each([[1280, 800], [1920, 1080]])('keeps the form and a wordless picture side by side at %i px, the picture hidden from screen readers', async (width, height) => {
    await page.viewport(width, height);
    await open('/sign-in', {});
    await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();
    const form = document.querySelector('.entry-form')!.getBoundingClientRect();
    const picture = document.querySelector('.entry-art')!;
    expect(form.right).toBe(picture.getBoundingClientRect().left);
    expect(picture.getBoundingClientRect().height).toBe(height);
    expect(picture.getAttribute('aria-hidden')).toBe('true');
    expect(picture.textContent!.trim()).toBe('');
    await page.viewport(1280, 800);
  });

  it('puts the form first on a phone and the picture under it, with no sideways scroll', async () => {
    await page.viewport(360, 740);
    await open('/sign-in', {});
    await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();
    const submit = document.querySelector('form button[type="submit"]')!.getBoundingClientRect();
    expect(document.querySelector('.entry-art')!.getBoundingClientRect().top).toBeGreaterThan(submit.bottom);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    await page.viewport(1280, 800);
  });

  it('plays the entrance of the picture once, so it stands still from sign-in to sign-up', async () => {
    const router = await open('/sign-in', {});
    await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();
    await router.push('/sign-up');
    await expect.element(heading(AUTH_MESSAGES.vi.signUp)).toBeVisible();
    expect(document.querySelector('.entry-squares')!.classList.contains('enters')).toBe(false);
  });

  it('lines the consent error up with the text of the consent', async () => {
    await open('/sign-up', {});
    await page.getByRole('button', { name: AUTH_MESSAGES.vi.signUp }).click();
    await expect.element(page.getByText(AUTH_MESSAGES.vi.consentRequired)).toBeVisible();
    await motionEnded();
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
    await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();

    await signIn(`  ${EMAIL} `, PASSWORD);
    await expect.element(heading('Tổng quan')).toBeVisible();
    expect(sent).toEqual({ email: EMAIL, password: PASSWORD });
    expect(router.currentRoute.value.fullPath).toBe(HOME_SIGNED_IN);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-token');
    expect(document.querySelector('[data-test="restored-account"] a')).toBeNull();
  });

  it.each([
    { lang: 'vi', dashboard: 'Tổng quan', cancelled: 'Việc xóa tài khoản đã được hủy.', turnedOff: 'Các liên kết chia sẻ lộ trình trước đây đã bị tắt.', action: 'Chọn lộ trình để chia sẻ lại' },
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
    await page.getByLabelText(AUTH_MESSAGES[lang].password, { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: AUTH_MESSAGES[lang].signIn }).click();
    await expect.element(heading(dashboard)).toBeVisible();
    await expect.element(page.getByText(cancelled, { exact: true })).toBeVisible();
    const announcement = document.querySelector('[data-test="restored-account"] [role="status"]');
    expect(announcement?.textContent).toContain(turnedOff);
    await page.getByRole('link', { name: action }).click();
    await expect.poll(() => router.currentRoute.value.name, { timeout: 10_000 }).toBe('plan-list');
    await page.getByRole('button', { name: PLANNER_MESSAGES[lang].share, exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect.element(dialog.getByText(plan.name, { exact: true })).toBeVisible();
    await expect.element(dialog.getByRole('button', { name: SHARING_MESSAGES[lang].createLink })).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).not.toBeInTheDocument();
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
    await expect.element(heading(AUTH_MESSAGES.vi.signIn)).toBeVisible();
    await expect.element(page.getByRole('status').filter({ hasText: 'Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.' })).toBeInTheDocument();
    expect(router.currentRoute.value.fullPath).toBe('/sign-in?redirect=/transcript');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();

    await signIn(EMAIL, PASSWORD);
    await expect.element(heading('Bảng điểm')).toBeVisible();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-token');
  });
});
