import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { API_URL } from '../api.js';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { NOT_STARTED } from '../onboarding/api.js';
import type { Theme } from '../shell/theme.js';
import '../styles.css';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import DashboardView from './DashboardView.vue';

const INTRO_KEY = 'oc-dashboard-intro';
const THEMES: readonly Theme[] = ['light', 'dark'];
const CHANGES = [0.12, -0.12];
const TEXT_CONTRAST_MIN = 4.5;
const DESKTOP = 1280;
const HEIGHT = 800;
const CHIP_DRAWN_TIMEOUT_MS = 10_000;
const PARKING_SPOT_PX = 4;

async function parkPointerInTheBottomRightCorner(): Promise<void> {
  const spot = document.createElement('div');
  Object.assign(spot.style, { position: 'fixed', right: '0', bottom: '0', width: `${PARKING_SPOT_PX}px`, height: `${PARKING_SPOT_PX}px` });
  document.body.append(spot);
  await userEvent.hover(spot);
  spot.remove();
}

let wrapper: VueWrapper | undefined;

function auditWithChange(change: number) {
  const base = degreeAudit();
  const first = base.terms[0]!;
  const graded = { ...first, term: { year: 2025, number: 1 as const }, average: 9, cumulativeAccumulatedAverageChange: change, attempts: [] };
  return degreeAudit({ terms: [first, graded] });
}

async function render(change: number) {
  let markAuditServed = () => {};
  const auditServed = new Promise<void>((resolve) => (markAuditServed = resolve));
  const routes = {
    'GET /users/me/audit': () => {
      markAuditServed();
      return Response.json(auditWithChange(change));
    },
    'GET /plans': { plans: [] },
    'GET /notifications': { notifications: [], nextBefore: null },
    'GET /academic-calendar': { events: [] },
    'GET /users/me/onboarding': NOT_STARTED,
  };
  const fetchSpy = mockApi(routes);
  const app = await setup('/dashboard');
  wrapper = mount(DashboardView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await auditServed;
  await flushPromises();
  await expectEveryRouteCalledAndNoneUnexpected(fetchSpy, routes);
  return wrapper;
}

async function expectEveryRouteCalledAndNoneUnexpected(fetchSpy: MockInstance, routes: Record<string, unknown>) {
  const answers = await Promise.allSettled(fetchSpy.mock.results.map((result) => result.value));
  expect(answers.filter((answer) => answer.status === 'rejected')).toEqual([]);
  const called = fetchSpy.mock.calls.map(([input, init]) => `${init?.method ?? 'GET'} ${String(input).slice(API_URL.length).split('?')[0]}`);
  expect([...new Set(called)].sort()).toEqual(Object.keys(routes).sort());
}

describe('DashboardView in a real browser', () => {
  beforeEach(async () => {
    sessionStorage.setItem(INTRO_KEY, '1');
    await page.viewport(DESKTOP, HEIGHT);
    await parkPointerInTheBottomRightCorner();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    delete document.documentElement.dataset.theme;
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it.each(THEMES)('keeps the GPA change chip at 4.5:1, up or down (%s, #119)', async (theme) => {
    document.documentElement.dataset.theme = theme;
    for (const change of CHANGES) {
      const w = await render(change);
      await vi.waitFor(() => expect(w.find('[data-test="gpa-change"]').exists()).toBe(true), { timeout: CHIP_DRAWN_TIMEOUT_MS });
      const chip = w.get('[data-test="gpa-change"]').element;
      await Promise.all(chip.getAnimations({ subtree: true }).map((a) => a.finished));
      expect(textContrast(chip), String(change)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      w.unmount();
      wrapper = undefined;
    }
  });
});

describe('DashboardView in a real browser: where focus goes from "Back to now" (APG dialog pattern, note 2)', () => {
  beforeEach(async () => {
    sessionStorage.setItem(INTRO_KEY, '1');
    await page.viewport(DESKTOP, HEIGHT);
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it.each([
    { where: 'beside the term picker', selector: '[data-test="back-to-now"]' },
    { where: 'in the summary of a past term', selector: '.db-sum + button' },
  ])('moves focus to the term picker from "Back to now" $where', async ({ selector }) => {
    const w = await render(CHANGES[0]!);
    await expect.poll(() => w.find('[data-test="previous-term"]').exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="previous-term"]').element);
    await expect.poll(() => w.find(selector).exists()).toBe(true);
    await pressEnterOn(w.get(selector).element);
    await expect.poll(() => w.find(selector).exists()).toBe(false);
    await expect.poll(focused).toBe('term-label');
  });
});
