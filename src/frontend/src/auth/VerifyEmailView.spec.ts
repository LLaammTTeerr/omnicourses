import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STORAGE_KEYS } from '../account-storage.js';
import { callsOf, lost, mockApi, restoreMocksAfterCheckingCalls, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { useAuth } from './store.js';
import { authResult, FINISHED_ONBOARDING } from './testing/fixtures.js';
import { AUTH_MESSAGES } from './messages.js';
import VerifyEmailView from './VerifyEmailView.vue';

const m = AUTH_MESSAGES.vi;
const CONFIRM = 'POST /auth/email-verification/confirm';
const TOKEN = 'z'.repeat(43);
const NO_CONTENT = () => new Response(null, { status: 204 });
let wrapper: VueWrapper | undefined;

async function render(path = `/verify-email#${TOKEN}`, signedIn = false): Promise<VueWrapper> {
  const { pinia, router } = await setup(path, { signedIn });
  wrapper = mount(VerifyEmailView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  return wrapper;
}

async function confirm(w: VueWrapper): Promise<void> {
  await w.get('form').trigger('submit');
  await flushPromises();
}

describe('VerifyEmailView (ADR 0027)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    restoreMocksAfterCheckingCalls();
  });

  it('uses the link only when the button is pressed, signed out too', async () => {
    const fetch = mockApi({ [CONFIRM]: NO_CONTENT });
    const w = await render();
    expect(fetch).not.toHaveBeenCalled();
    await confirm(w);
    const calls = callsOf(fetch, 'POST');
    expect(calls).toHaveLength(1);
    expect(sentBody(calls[0]![1])).toEqual({ token: TOKEN });
    expect(w.get('[role="status"]').text()).toBe(m.verifyDone);
    expect(w.find('form').exists()).toBe(false);
    expect(w.get('.auth-other a').attributes('href')).toBe('/sign-in');
  });

  it('refreshes the session of a signed-in student, so the notice goes away', async () => {
    mockApi({ [CONFIRM]: NO_CONTENT, 'POST /auth/refresh': authResult({ emailVerificationOffered: false }) });
    const w = await render(undefined, true);
    useAuth().carried = { onboarding: FINISHED_ONBOARDING, emailVerificationOffered: true };
    await confirm(w);
    expect(useAuth().carried?.emailVerificationOffered).toBe(false);
    expect(w.get('.auth-other a').attributes('href')).toBe('/dashboard');
  });

  it('says a used or expired link cannot be used, and takes the button away', async () => {
    mockApi({ [CONFIRM]: status(400, { statusCode: 400, code: 'email_link_invalid', message: 'x' }) });
    const w = await render();
    await confirm(w);
    expect(w.get('[role="alert"]').text()).toBe(m.verifyLinkInvalid);
    expect(w.find('form').exists()).toBe(false);
  });

  it('says the same without calling the API when the address has no token', async () => {
    const fetch = mockApi({});
    const w = await render('/verify-email');
    expect(w.get('[role="alert"]').text()).toBe(m.verifyLinkInvalid);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['was refused', `/verify-email#${TOKEN}`],
    ['has no token', '/verify-email'],
  ])('brings back a closed notice when the link %s, signed out too', async (_, path) => {
    localStorage.setItem(ACCOUNT_STORAGE_KEYS.verifyEmailDismissed, 'u1');
    mockApi({ [CONFIRM]: status(400, { statusCode: 400, code: 'email_link_invalid', message: 'x' }) });
    const w = await render(path);
    if (w.find('form').exists()) await confirm(w);
    expect(localStorage.getItem(ACCOUNT_STORAGE_KEYS.verifyEmailDismissed)).toBeNull();
  });

  it.each([
    ['the network fails', lost, m.unreachable],
    ['there were too many attempts', status(429), m.rateLimited],
  ])('keeps the button for another try when %s', async (_, answer, words) => {
    mockApi({ [CONFIRM]: answer });
    const w = await render();
    await confirm(w);
    expect(w.get('[role="alert"]').text()).toBe(words);
    expect(w.find('form').exists()).toBe(true);
  });
});
