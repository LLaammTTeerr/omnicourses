import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { NOT_STARTED } from '../onboarding/api.js';
import type { Theme } from '../shell/theme.js';
import '../styles.css';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import DashboardView from './DashboardView.vue';

const INTRO_KEY = 'oc-dashboard-intro';
const THEMES: readonly Theme[] = ['light', 'dark'];
const CHANGES = [0.12, -0.12];
const TEXT_CONTRAST_MIN = 4.5;
const DESKTOP = 1280;
const HEIGHT = 800;

let wrapper: VueWrapper | undefined;

function auditWithChange(change: number) {
  const base = degreeAudit();
  const first = base.terms[0]!;
  const graded = { ...first, term: { year: 2025, number: 1 as const }, average: 9, cumulativeAccumulatedAverageChange: change, attempts: [] };
  return degreeAudit({ terms: [first, graded] });
}

async function render(change: number) {
  mockApi({
    'GET /users/me/audit': auditWithChange(change),
    'GET /plans': { plans: [] },
    'GET /notifications': { notifications: [], nextBefore: null },
    'GET /academic-calendar': { events: [] },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const app = await setup('/dashboard');
  wrapper = mount(DashboardView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return wrapper;
}

describe('DashboardView in a real browser', () => {
  beforeEach(async () => {
    sessionStorage.setItem(INTRO_KEY, '1');
    await page.viewport(DESKTOP, HEIGHT);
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
      await vi.waitFor(() => expect(w.find('[data-test="gpa-change"]').exists()).toBe(true));
      const chip = w.get('[data-test="gpa-change"]').element;
      await Promise.all(chip.getAnimations({ subtree: true }).map((a) => a.finished));
      expect(textContrast(chip), String(change)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      w.unmount();
      wrapper = undefined;
    }
  });
});
