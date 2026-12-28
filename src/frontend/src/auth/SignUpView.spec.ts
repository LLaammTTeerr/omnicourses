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
    expect(w.get('#sign-up-password-error').text()).toBe('Cần thêm 5 ký tự.');
    expect(w.get('#sign-up-consent-error').text()).toBe(AUTH_MESSAGES.vi.consentRequired);
    expect(w.get('#sign-up-consent').attributes('aria-invalid')).toBe('true');
    expect(document.activeElement?.id).toBe('sign-up-displayName');
  });

  it('says how long a password must be when none was typed, and separates the privacy link from the sentence before it', async () => {
    const { w } = await render();
    await submit(w);
    expect(w.get('#sign-up-password-error').text()).toBe('Nhập ít nhất 10 ký tự.');
    expect(w.get('.consent').text()).toContain('muộn hơn. Đọc thông báo quyền riêng tư');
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
    expect(w.get('#sign-up-failure').text()).toBe(AUTH_MESSAGES.vi.unreachable);
    useLocale().set('en');
    await nextTick();
    expect(w.get('#sign-up-failure').text()).toBe(AUTH_MESSAGES.en.unreachable);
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

  it('shows the one rule the server has for a password, and ticks it when it is met', async () => {
    const { w } = await render();
    const rule = () => w.get('[data-test="password-rule"]');
    const typed = async (password: string) => {
      await w.get('#sign-up-password').setValue(password);
      return [rule().text(), rule().classes('met')];
    };
    expect(rule().text()).toBe('Từ 10 đến 128 ký tự');
    expect(await typed('Aa1!')).toEqual(['Từ 10 đến 128 ký tự', false]);
    expect(await typed('Password1!')).toEqual(['Từ 10 đến 128 ký tự (đạt)', true]);
    expect(await typed('z'.repeat(128))).toEqual(['Từ 10 đến 128 ký tự (đạt)', true]);
    expect(await typed('z'.repeat(129))).toEqual(['Từ 10 đến 128 ký tự', false]);
    useLocale().set('en');
    expect(await typed('Password1!')).toEqual(['10 to 128 characters (met)', true]);
    expect(w.text()).not.toMatch(/strong|weak/i);
    expect(w.get('#sign-up-password').attributes('aria-describedby')).toBe('sign-up-password-rule');
  });

  it('counts password characters as the server does, so five emoji are not ten characters', async () => {
    const fetch = mockApi({});
    const { w } = await render();
    await fill(w, { password: '😀'.repeat(5) });
    expect(w.get('[data-test="password-rule"]').classes('met')).toBe(false);
    await submit(w);
    expect(fetch).not.toHaveBeenCalled();
    expect(w.get('#sign-up-password-error').text()).toBe('Cần thêm 5 ký tự.');
  });

  it('says what will happen to the data in the words of the other places', async () => {
    const { w } = await render();
    expect(w.get('#sign-up-consent-detail').text()).toBe('Dữ liệu bị xóa 30 ngày sau khi bạn xóa tài khoản. Bản sao lưu bị xóa muộn hơn.');
    useLocale().set('en');
    await nextTick();
    expect(w.get('#sign-up-consent-detail').text()).toBe('Your data is deleted 30 days after you delete your account. Backup copies are deleted later.');
  });

  it('links the privacy notice beside the consent box, in a new tab so the form keeps what was typed (TC-B1-USER-01p)', async () => {
    mockApi({});
    const { w } = await render();
    await fill(w, { consent: false });
    const link = w.get('[data-test="privacy-link"]');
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
    expect(document.activeElement?.id).toBe('sign-up-email');
    expect((w.get('#sign-up-password').element as HTMLInputElement).value).toBe('zz-password-1');
    expect(alert.get('a').attributes('href')).toBe('/sign-in?redirect=/settings');
    expect(alert.element.closest('.field')).toBe(w.get('#sign-up-email').element.closest('.field'));
    expect(w.get('#sign-up-email').attributes('aria-describedby')).toBe(alert.attributes('id'));
    expect(useAuth().signedIn).toBe(false);
    await w.get('#sign-up-email').setValue('zz-other@example.com');
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it('marks the email the API refuses, with no general callout (400)', async () => {
    mockApi({ 'POST /auth/sign-up': status(400, { statusCode: 400, code: 'validation_failed', message: ['email must be an email'] }) });
    const { w } = await render();
    await fill(w, { email: 'zz-student@example.com.' });
    await submit(w);
    expect(w.get('#sign-up-email').attributes('aria-invalid')).toBe('true');
    expect(w.get('#sign-up-email-error').text()).toBe(AUTH_MESSAGES.vi.emailInvalid);
    expect(document.activeElement?.id).toBe('sign-up-email');
    expect(w.find('#sign-up-failure').exists()).toBe(false);
    await w.get('#sign-up-email').setValue('zz-student@example.com');
    expect(w.get('#sign-up-email').attributes('aria-invalid')).toBeUndefined();
  });

  it.each([
    [429, AUTH_MESSAGES.vi.rateLimited],
    [400, AUTH_MESSAGES.vi.checkFields],
  ])('says what went wrong on a %i', async (code, message) => {
    mockApi({ 'POST /auth/sign-up': status(code, { message: ['password must be longer than or equal to 10 characters'] }) });
    const { w } = await render();
    await fill(w);
    await submit(w);
    expect(w.get('form [role="alert"]').text()).toBe(message);
  });
});
