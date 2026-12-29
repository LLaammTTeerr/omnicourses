import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useLocale } from '../locale.js';
import { mockApi, sentBody, status, restoreMocksAfterCheckingCalls } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import SignInView from './SignInView.vue';
import { useAuth } from './store.js';
import { authResult } from './testing/fixtures.js';
import { AUTH_MESSAGES } from './messages.js';
import { warmRoutes } from '../testing/routes.js';

let wrapper: VueWrapper | undefined;

async function render(path = '/sign-in') {
  const { pinia, router } = await setup(path, { signedIn: false });
  wrapper = mount(SignInView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  return { w: wrapper, router };
}

async function fill(w: VueWrapper, email: string, password: string) {
  await w.get('#sign-in-email').setValue(email);
  await w.get('#sign-in-password').setValue(password);
  await w.get('form').trigger('submit');
  await flushPromises();
}

beforeAll(() => warmRoutes('dashboard', 'settings'));

describe('SignInView (F1, issue #13)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    restoreMocksAfterCheckingCalls();
  });

  it('checks the fields before calling the API, and says what is wrong next to each', async () => {
    const fetch = mockApi({});
    const { w } = await render();
    await fill(w, 'not-an-email', '');
    expect(fetch).not.toHaveBeenCalled();
    expect(w.get('#sign-in-email').attributes('aria-invalid')).toBe('true');
    expect(w.get('#sign-in-email-error').text()).toBe(AUTH_MESSAGES.vi.emailInvalid);
    expect(w.get('#sign-in-password-error').text()).toBe(AUTH_MESSAGES.vi.passwordRequired);
    expect(w.get('#sign-in-email').attributes('aria-describedby')).toBe('sign-in-email-error');
    expect(document.activeElement?.id).toBe('sign-in-email');
  });

  it('rewords what is already shown when the language changes', async () => {
    mockApi({ 'POST /auth/sign-in': status(401) });
    const { w } = await render();
    await fill(w, 'not-an-email', '');
    useLocale().set('en');
    await nextTick();
    expect(w.get('#sign-in-email-error').text()).toBe(AUTH_MESSAGES.en.emailInvalid);
    expect(w.get('#sign-in-password-error').text()).toBe(AUTH_MESSAGES.en.passwordRequired);
    useLocale().set('vi');
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    useLocale().set('en');
    await nextTick();
    expect(w.get('[role="alert"]').text()).toBe(AUTH_MESSAGES.en.wrongCredentials);
  });

  it('signs in, keeps the session, and opens the page the guard came from', async () => {
    const fetch = mockApi({ 'POST /auth/sign-in': () => Response.json(authResult({ token: 'zz-new' })) });
    const { w, router } = await render('/sign-in?redirect=/settings');
    await fill(w, '  zz-student@example.com ', 'zz-password-1');
    expect(sentBody(fetch.mock.calls[0]![1])).toEqual({ email: 'zz-student@example.com', password: 'zz-password-1' });
    expect(useAuth().token).toBe('zz-new');
    expect(router.currentRoute.value.fullPath).toBe('/settings');
  });

  it('starts loading the page that opens after sign-in once the email is typed, and loads it only that once', async () => {
    mockApi({ 'POST /auth/sign-in': () => Response.json(authResult()) });
    const { w, router } = await render('/sign-in?redirect=/zz-next');
    const load = vi.fn(async () => ({ render: () => null }));
    router.addRoute({ path: '/zz-next', meta: { auth: 'required', onboarding: 'optional' }, component: load });

    await w.get('#sign-in-email').setValue('zz-student@');
    expect(load).not.toHaveBeenCalled();
    await w.get('#sign-in-email').setValue('zz-student@example.com');
    expect(load).toHaveBeenCalledTimes(1);

    await fill(w, 'zz-other@example.com', 'zz-password-1');
    expect(router.currentRoute.value.fullPath).toBe('/zz-next');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('leaves the form as it is when that page cannot be loaded ahead of the sign-in', async () => {
    mockApi({});
    const { w, router } = await render('/sign-in?redirect=/zz-next');
    router.addRoute({ path: '/zz-next', meta: { auth: 'required', onboarding: 'optional' }, component: () => Promise.reject(new Error('Failed to fetch dynamically imported module')) });

    await w.get('#sign-in-email').setValue('zz-student@example.com');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/sign-in?redirect=/zz-next');
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it.each([true, false])('records a restoration notice only for a sign-in that cancelled deletion: %s', async (accountRestored) => {
    mockApi({ 'POST /auth/sign-in': () => Response.json(authResult({ accountRestored })) });
    const { w } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    expect(useAuth().restoredNotice).toBe(accountRestored);
  });

  it('opens the dashboard when nothing asked for another page', async () => {
    mockApi({ 'POST /auth/sign-in': () => Response.json(authResult()) });
    const { w, router } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    expect(router.currentRoute.value.fullPath).toBe('/dashboard');
  });

  it('marks the email the API refuses, with no general callout (400)', async () => {
    mockApi({ 'POST /auth/sign-in': status(400, { statusCode: 400, code: 'validation_failed', message: ['email must be an email'] }) });
    const { w } = await render();
    await fill(w, 'zz-student@example.com.', 'zz-password-1');
    expect(w.get('#sign-in-email').attributes('aria-invalid')).toBe('true');
    expect(w.get('#sign-in-email-error').text()).toBe(AUTH_MESSAGES.vi.emailInvalid);
    expect(document.activeElement?.id).toBe('sign-in-email');
    expect(w.find('#sign-in-failure').exists()).toBe(false);
    await w.get('#sign-in-email').setValue('zz-student@example.com');
    expect(w.get('#sign-in-email').attributes('aria-invalid')).toBeUndefined();
  });

  it.each([
    [401, 'Email hoặc mật khẩu không đúng.'],
    [429, AUTH_MESSAGES.vi.rateLimited],
    [400, AUTH_MESSAGES.vi.checkFields],
    [503, AUTH_MESSAGES.vi.unreachable],
  ])('says what went wrong on a %i, and stays signed out', async (code, message) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockApi({ 'POST /auth/sign-in': status(code) });
    const { w, router } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    const alert = w.get('form [role="alert"]');
    expect(alert.text()).toBe(message);
    expect(w.get('#sign-in-password').attributes('aria-describedby')).toBe(alert.attributes('id'));
    expect(useAuth().signedIn).toBe(false);
    expect(router.currentRoute.value.name).toBe('sign-in');
  });

  it('says the account is locked for up to 15 minutes when wrong passwords locked it (429 too_many_sign_in_attempts)', async () => {
    mockApi({ 'POST /auth/sign-in': status(429, { statusCode: 429, code: 'too_many_sign_in_attempts', message: 'locked' }) });
    const { w } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    expect(w.get('[role="alert"]').text()).toBe('Tài khoản tạm khóa. Thử lại sau 15 phút.');
    expect(useAuth().signedIn).toBe(false);
  });

  it('says when the API cannot be reached at all', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const { w } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    expect(w.get('[role="alert"]').text()).toBe(AUTH_MESSAGES.vi.unreachable);
  });

  it('clears the password and puts the cursor back in it after a failed sign-in, and keeps the email', async () => {
    mockApi({ 'POST /auth/sign-in': status(401) });
    const { w } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    expect((w.get('#sign-in-password').element as HTMLInputElement).value).toBe('');
    expect((w.get('#sign-in-email').element as HTMLInputElement).value).toBe('zz-student@example.com');
    expect(document.activeElement?.id).toBe('sign-in-password');
    expect(w.find('#sign-in-password-error').exists()).toBe(false);
  });

  it('shakes the form once for each failed submit', async () => {
    mockApi({ 'POST /auth/sign-in': status(401) });
    const { w } = await render();
    const shaking = () => w.get('form').classes('shake');
    expect(shaking()).toBe(false);
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    expect(shaking()).toBe(true);
    w.get('form').element.dispatchEvent(new Event('animationend'));
    expect(shaking()).toBe(false);
  });

  it('drops a field’s error as soon as the field is right', async () => {
    mockApi({});
    const { w } = await render();
    await fill(w, 'not-an-email', 'zz-password-1');
    expect(w.find('#sign-in-email-error').exists()).toBe(true);
    await w.get('#sign-in-email').setValue('zz-student@example.com');
    expect(w.find('#sign-in-email-error').exists()).toBe(false);
  });

  it('keeps the button’s label and sends once while the sign-in is running', async () => {
    let answer!: (response: Response) => void;
    const fetch = mockApi({ 'POST /auth/sign-in': () => new Promise<Response>((resolve) => (answer = resolve)) });
    const { w } = await render();
    await fill(w, 'zz-student@example.com', 'zz-password-1');
    const button = w.get('button[type="submit"]');
    expect(button.text()).toBe(AUTH_MESSAGES.vi.signIn);
    expect(button.attributes('aria-disabled')).toBe('true');
    await w.get('form').trigger('submit');
    expect(fetch).toHaveBeenCalledTimes(1);
    answer(Response.json(authResult()));
    await flushPromises();
    expect(button.attributes('aria-disabled')).toBeUndefined();
  });

  it('keeps the redirect on the link to sign-up', async () => {
    const { w } = await render('/sign-in?redirect=/settings');
    expect(w.get('a[href^="/sign-up"]').attributes('href')).toBe('/sign-up?redirect=/settings');
  });
});
