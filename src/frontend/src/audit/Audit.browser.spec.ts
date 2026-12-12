import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { degreeAudit } from './testing/fixtures.js';

const NARROWEST_SUPPORTED_WIDTH = 360;
const PHONE_HEIGHT = 780;

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function groupsWiderThanTheScreen(): string[] {
  const screen = document.documentElement.clientWidth;
  return [...document.querySelectorAll<HTMLElement>('[data-test="group"]')]
    .filter((group) => [...group.children].some((part) => part.getBoundingClientRect().right > screen))
    .map((group) => group.querySelector('h2')?.textContent ?? '');
}

it.each(['vi', 'en'] as const)('fits every requirement group on a 360 px phone screen in %s', async (lang) => {
  await page.viewport(NARROWEST_SUPPORTED_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit(),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/audit');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.poll(() => document.querySelectorAll('[data-test="group-state"]').length).toBeGreaterThan(0);
  await document.fonts.ready;

  expect(groupsWiderThanTheScreen()).toEqual([]);
  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});
