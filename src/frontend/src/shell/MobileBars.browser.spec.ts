import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 780;
const SUBPIXEL_TOLERANCE = 0.5;
const MAX_BAR_HEIGHT = { vi: 84, en: 66 };

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

it.each(['vi', 'en'] as const)('aligns the phone tab icons and labels in %s', async (lang) => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit(),
    'GET /plans': { plans: [] },
    'GET /notifications': { notifications: [], nextBefore: null },
    'GET /notifications/unread-count': { unread: 0 },
    'GET /academic-calendar': { events: [] },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/dashboard');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await document.fonts.ready;

  const bar = wrapper.get('.tabbar').element.getBoundingClientRect();
  const tabs = wrapper.findAll('.tabbar > :is(a, button)').map((tab) => {
    const icon = tab.get('svg').element.getBoundingClientRect();
    const label = tab.get('span').element;
    const range = document.createRange();
    range.selectNodeContents(label);
    return {
      text: label.textContent ?? '',
      href: tab.attributes('href'),
      iconTop: icon.top,
      gap: label.getBoundingClientRect().top - icon.bottom,
      lines: range.getClientRects().length,
    };
  });
  const [first] = tabs;
  expect(bar.height).toBeLessThanOrEqual(MAX_BAR_HEIGHT[lang]);
  const reserve = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom);
  expect(reserve).toBeGreaterThanOrEqual(window.innerHeight - bar.top);
  for (const tab of tabs) {
    const lines = lang === 'vi' && tab.href === '/explorer' ? 2 : 1;
    expect.soft(tab.lines, tab.text).toBe(lines);
    expect.soft(Math.abs(tab.iconTop - first!.iconTop), tab.text).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE);
    expect.soft(Math.abs(tab.gap - first!.gap), tab.text).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE);
  }
});
