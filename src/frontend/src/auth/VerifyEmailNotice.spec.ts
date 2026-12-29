import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACCOUNT_STORAGE_KEYS } from '../account-storage.js';
import { callsOf, lost, mockApi, restoreMocksAfterCheckingCalls, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import { useAuth } from './store.js';
import { authResult, FINISHED_ONBOARDING, user } from './testing/fixtures.js';
import { AUTH_MESSAGES } from './messages.js';
import VerifyEmailNotice from './VerifyEmailNotice.vue';

const m = AUTH_MESSAGES.vi;
const SEND = 'POST /auth/email-verification';
let wrapper: VueWrapper | undefined;

function render(emailVerificationOffered = true): VueWrapper {
  const pinia = signedInPinia();
  useAuth().carried = { onboarding: FINISHED_ONBOARDING, emailVerificationOffered };
  wrapper = mount(VerifyEmailNotice, { global: { plugins: [pinia] }, attachTo: document.body });
  return wrapper;
}

async function press(w: VueWrapper, name: string): Promise<void> {
  await w.findAll('button').find((button) => button.text() === name)!.trigger('click');
  await flushPromises();
}

describe('VerifyEmailNotice (ADR 0027)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    restoreMocksAfterCheckingCalls();
  });

  it('shows nothing when the server does not offer verification', () => {
    expect(render(false).find('[data-test="verify-email"]').exists()).toBe(false);
  });

  it.each(['vi', 'en'] as const)('never says a link was sent when that is not known (%s)', (lang) => {
    const { verifyWhy, verifyWait } = AUTH_MESSAGES[lang];
    for (const words of [verifyWhy(user().email), verifyWait]) expect(words).not.toMatch(/đã gửi|vừa gửi|sent to|just sent/i);
  });

  it('sends a new link and says where it went', async () => {
    const fetch = mockApi({ [SEND]: () => new Response(null, { status: 204 }) });
    const w = render();
    expect(w.get('[role="status"]').text()).toContain(m.verifyWhy(user().email));
    await press(w, m.verifySend);
    expect(callsOf(fetch, 'POST')).toHaveLength(1);
    expect(w.get('[role="status"]').text()).toContain(m.verifySent(user().email));
  });

  it.each([
    ['the limit is reached', status(429, { statusCode: 429, code: 'too_many_emails', message: 'x' }), m.verifyWait],
    ['the mail service fails', status(503), m.verifyFailed],
    ['the network fails', lost, m.verifyFailed],
  ])('says so when %s', async (_, answer, words) => {
    mockApi({ [SEND]: answer });
    const w = render();
    await press(w, m.verifySend);
    expect(w.get('[role="status"]').text()).toContain(words);
  });

  it('goes away when the email was verified on another device', async () => {
    mockApi({
      [SEND]: status(409, { statusCode: 409, code: 'email_already_verified', message: 'x' }),
      'POST /auth/refresh': authResult({ emailVerificationOffered: false }),
    });
    const w = render();
    await press(w, m.verifySend);
    expect(w.find('[data-test="verify-email"]').exists()).toBe(false);
  });

  it('stays dismissed after a reload, for this account only', async () => {
    await press(render(), m.dismissRestored);
    expect(wrapper!.find('[data-test="verify-email"]').exists()).toBe(false);
    wrapper!.unmount();
    expect(render().find('[data-test="verify-email"]').exists()).toBe(false);
    wrapper!.unmount();
    localStorage.setItem(ACCOUNT_STORAGE_KEYS.verifyEmailDismissed, 'another-account');
    expect(render().find('[data-test="verify-email"]').exists()).toBe(true);
  });
});
