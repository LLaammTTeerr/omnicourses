import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useLocale } from '../locale.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import SignUpView from './SignUpView.vue';
import { useAuth } from './store.js';
import { authResult } from './testing/fixtures.js';
import { AUTH_MESSAGES } from './messages.js';
import { warmRoutes } from '../testing/routes.js';

let wrapper: VueWrapper | undefined;

async function render(path = '/sign-up') {
  const { pinia, router } = await setup(path, { signedIn: false });
  wrapper = mount(SignUpView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  return { w: wrapper, router };
}

async function fill(w: VueWrapper, { name = 'Sinh viên thử', email = 'zz-student@example.com', password = 'zz-password-1', consent = true } = {}) {
  await w.get('#sign-up-displayName').setValue(name);
  await w.get('#sign-up-email').setValue(email);
  await w.get('#sign-up-password').setValue(password);
  await w.get('#sign-up-consent').setValue(consent);
}

async function submit(w: VueWrapper) {
  await w.get('form').trigger('submit');
  await flushPromises();
}

beforeAll(() => warmRoutes('dashboard'));

describe('SignUpView (F1, issue #13)', () => {
  it('starts loading the onboarding page, where a new student goes next, once the email is typed', async () => {
    mockApi({});
    const { w, router } = await render();
    const load = vi.fn(async () => ({ render: () => null }));
    router.addRoute({ path: '/onboarding', name: 'onboarding', meta: { auth: 'required', onboarding: 'optional' }, component: load });

    await w.get('#sign-up-email').setValue('zz-student@');
    expect(load).not.toHaveBeenCalled();
    await w.get('#sign-up-email').setValue('zz-student@example.com');
    await w.get('#sign-up-email').setValue('zz-student2@example.com');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('creates the account with the consent the API records, and opens the dashboard', async () => {
    const fetch = mockApi({ 'POST /auth/sign-up': () => Response.json(authResult({ token: 'zz-new' }), { status: 201 }) });
    const { w, router } = await render();
    await fill(w, { name: '  Sinh viên thử ', email: ' zz-student@example.com ' });
    await submit(w);
    expect(sentBody(fetch.mock.calls[0]![1])).toEqual({
      displayName: 'Sinh viên thử',
      email: 'zz-student@example.com',
      password: 'zz-password-1',
      acceptedTerms: true,
    });
    expect(useAuth().token).toBe('zz-new');
    expect(router.currentRoute.value.fullPath).toBe('/dashboard');
  });

  it('refuses to send without consent, a name, a valid email and a 10-character password', async () => {
    const fetch = mockApi({});
    const { w } = await render();
    await fill(w, { name: '   ', email: 'zz@', password: 'short', consent: false });
    await submit(w);
    expect(fetch).not.toHaveBeenCalled();
    expect(w.get('#sign-up-displayName-error').text()).toBe(AUTH_MESSAGES.vi.displayNameRequired);
    expect(w.get('#sign-up-email-error').text()).toBe(AUTH_MESSAGES.vi.emailInvalid);
    expect(w.get('#sign-up-password-error').text()).toBe('Còn thiếu 5 ký tự.');
    expect(w.get('#sign-up-consent-error').text()).toBe(AUTH_MESSAGES.vi.consentRequired);
    expect(w.get('#sign-up-consent').attributes('aria-invalid')).toBe('true');
    expect(document.activeElement?.id).toBe('sign-up-displayName');
  });

  it('rewords what is already shown when the language changes', async () => {
    mockApi({ 'POST /auth/sign-up': status(503) });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render();
    await fill(w, { name: '', email: 'zz@', password: 'short', consent: false });
    await submit(w);
    useLocale().set('en');
    await nextTick();
    expect(w.get('#sign-up-displayName-error').text()).toBe(AUTH_MESSAGES.en.displayNameRequired);
    expect(w.get('#sign-up-email-error').text()).toBe(AUTH_MESSAGES.en.emailInvalid);
    expect(w.get('#sign-up-password-error').text()).toBe('5 more characters needed.');
    expect(w.get('#sign-up-consent-error').text()).toBe(AUTH_MESSAGES.en.consentRequired);
    useLocale().set('vi');
    await fill(w);
    await submit(w);
    expect(w.get('[data-test="failure"]').text()).toBe(AUTH_MESSAGES.vi.unreachable);
    useLocale().set('en');
    await nextTick();
    expect(w.get('[data-test="failure"]').text()).toBe(AUTH_MESSAGES.en.unreachable);
  });

  it('counts the display name in characters as the API does, so 100 emoji pass and 101 do not (#179)', async () => {
    const fetch = mockApi({ 'POST /auth/sign-up': () => Response.json(authResult(), { status: 201 }) });
    const { w } = await render();
    expect(w.get('#sign-up-displayName').attributes('maxlength')).toBeUndefined();
    await fill(w, { name: '😀'.repeat(101) });
    await submit(w);
    expect(fetch).not.toHaveBeenCalled();
    expect(w.get('#sign-up-displayName-error').text()).toBe(AUTH_MESSAGES.vi.displayNameTooLong);
    await fill(w, { name: '😀'.repeat(100) });
    await submit(w);
    expect(sentBody(fetch.mock.calls[0]![1])).toMatchObject({ displayName: '😀'.repeat(100) });
  });

  it('rates the password as the student types, in words as well as colour', async () => {
    const { w } = await render();
    const strength = () => w.get('[data-test="strength"]').text();
    expect(strength()).toBe(AUTH_MESSAGES.vi.passwordHint);
    await w.get('#sign-up-password').setValue('abc');
    expect(strength()).toBe('Còn thiếu 7 ký tự.');
    await w.get('#sign-up-password').setValue('abcdefghij');
    expect(strength()).toBe('Độ mạnh mật khẩu: Yếu');
    await w.get('#sign-up-password').setValue('abcdefghijklm1!');
    expect(strength()).toBe('Độ mạnh mật khẩu: Rất mạnh');
    useLocale().set('en');
    await nextTick();
    expect(strength()).toBe('Password strength: Very strong');
    expect(w.get('#sign-up-password').attributes('aria-describedby')).toBe('sign-up-password-strength');
  });

  it('links the privacy notice beside the consent box, in a new tab so the form keeps what was typed (TC-B1-USER-01p)', async () => {
    mockApi({});
    const { w } = await render();
    await fill(w, { consent: false });
    const link = w.get('.box [data-test="privacy-link"]');
    expect(link.attributes('href')).toBe('/privacy');
    expect(link.attributes('target')).toBe('_blank');
    expect(link.element.closest('label')).toBeNull();
    expect(link.text()).toBe('Đọc thông báo quyền riêng tư (mở ở tab mới)');
    useLocale().set('en');
    await nextTick();
    expect(link.text()).toBe('Read the privacy notice (opens in a new tab)');
    expect((w.get('#sign-up-consent').element as HTMLInputElement).checked).toBe(false);
  });

  it('says when the email already has an account, with a way to sign in that keeps the redirect (409)', async () => {
    mockApi({ 'POST /auth/sign-up': status(409, { statusCode: 409, code: 'email_taken', message: 'An account with this email already exists' }) });
    const { w } = await render('/sign-up?redirect=/settings');
    await fill(w);
    await submit(w);
    const alert = w.get('[role="alert"]');
    expect(alert.text()).toContain(AUTH_MESSAGES.vi.emailTaken);
    expect(alert.get('a').attributes('href')).toBe('/sign-in?redirect=/settings');
    expect(useAuth().signedIn).toBe(false);
  });

  it('marks the email the API refuses, with no general callout (400)', async () => {
    mockApi({ 'POST /auth/sign-up': status(400, { statusCode: 400, code: 'validation_failed', message: ['email must be an email'] }) });
    const { w } = await render();
    await fill(w, { email: 'zz-student@example.com.' });
    await submit(w);
    expect(w.get('#sign-up-email').attributes('aria-invalid')).toBe('true');
    expect(w.get('#sign-up-email-error').text()).toBe(AUTH_MESSAGES.vi.emailInvalid);
    expect(document.activeElement?.id).toBe('sign-up-email');
    expect(w.find('[data-test="failure"]').exists()).toBe(false);
  });

  it.each([
    [429, 'Quá nhiều lần thử từ mạng này. Đợi một phút rồi thử lại.'],
    [400, 'Có ô chưa hợp lệ. Kiểm tra lại rồi gửi lần nữa.'],
  ])('says what went wrong on a %i', async (code, message) => {
    mockApi({ 'POST /auth/sign-up': status(code, { message: ['password must be longer than or equal to 10 characters'] }) });
    const { w } = await render();
    await fill(w);
    await submit(w);
    expect(w.get('[role="alert"]').text()).toBe(message);
  });
});
