import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import { createMemoryHistory, type Router } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { degreeAudit } from '../audit/testing/fixtures.js';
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

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => {
  app?.unmount();
  host?.remove();
  app = host = undefined;
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
});

async function open(path: string, routes: Record<string, unknown>): Promise<Router> {
  mockApi({ 'GET /health': HEALTHY, 'GET /users/me/onboarding': onboarding(), ...routes });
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
