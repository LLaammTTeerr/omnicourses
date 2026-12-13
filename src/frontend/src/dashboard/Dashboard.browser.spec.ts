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
import { browserForcesColours, drawsRing, forceColours, outlineOf } from '../testing/forced-colours.js';
import { setup } from '../testing/signed-in.js';
import DashboardView from './DashboardView.vue';

const INTRO_KEY = 'oc-dashboard-intro';
const THEMES: readonly Theme[] = ['light', 'dark'];
const CHANGES = [0.12, -0.12];
const TEXT_CONTRAST_MIN = 4.5;
const DESKTOP = 1280;
const HEIGHT = 800;
const DRAWN_TIMEOUT_MS = 10_000;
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

  describe('focus on the selected term', () => {
    const background = (el: Element) => getComputedStyle(el).backgroundColor;

    async function drawn(selector: string): Promise<HTMLElement> {
      const w = await render(CHANGES[0]!);
      await vi.waitFor(() => expect(w.find(selector).exists()).toBe(true), { timeout: DRAWN_TIMEOUT_MS });
      return w.get(selector).element as HTMLElement;
    }

    async function openTermPicker(): Promise<HTMLElement> {
      (await drawn('[data-test="term-label"]')).focus();
      await userEvent.keyboard('{Enter}');
      await expect.poll(() => document.activeElement?.getAttribute('aria-selected')).toBe('true');
      return document.activeElement as HTMLElement;
    }

    async function focusNextTerm(from: HTMLElement): Promise<HTMLElement> {
      await userEvent.keyboard('{ArrowDown}');
      await expect.poll(() => document.activeElement).not.toBe(from);
      return document.activeElement as HTMLElement;
    }

    it('shows it in the term picker as on any other term', async () => {
      const selected = await openTermPicker();
      const focusedSelected = background(selected);

      const other = await focusNextTerm(selected);

      expect(focusedSelected).toBe(background(other));
      expect(focusedSelected).not.toBe(background(selected));
    });

    it('shows it in the strip of terms as on any other term', async () => {
      const selected = (await drawn('[data-test="terms"]')).querySelector<HTMLElement>('.sel')!;
      const unfocused = outlineOf(selected);
      selected.focus();
      await userEvent.tab();
      const otherFocused = outlineOf(document.activeElement!);

      await userEvent.tab({ shift: true });

      expect(document.activeElement).toBe(selected);
      expect(outlineOf(selected)).toEqual(otherFocused);
      expect(outlineOf(selected)).not.toEqual(unfocused);
    });

    describe.runIf(browserForcesColours)('under forced colours, which drop the highlight', () => {
      afterEach(() => forceColours(false));

      it('rings the focused term of the picker and no other', async () => {
        await forceColours(true);
        const ringed = () => [...document.querySelectorAll<HTMLElement>('#db-tpick [role="option"]')].filter((option) => drawsRing(outlineOf(option))).map((option) => option.dataset.pick);
        const selected = await openTermPicker();
        expect(ringed()).toEqual([selected.dataset.pick]);

        const other = await focusNextTerm(selected);

        expect(ringed()).toEqual([other.dataset.pick]);
      });
    });
  });

  it.each(THEMES)('keeps the GPA change chip at 4.5:1, up or down (%s, #119)', async (theme) => {
    document.documentElement.dataset.theme = theme;
    for (const change of CHANGES) {
      const w = await render(change);
      await vi.waitFor(() => expect(w.find('[data-test="gpa-change"]').exists()).toBe(true), { timeout: DRAWN_TIMEOUT_MS });
      const chip = w.get('[data-test="gpa-change"]').element;
      await Promise.all(chip.getAnimations({ subtree: true }).map((a) => a.finished));
      expect(textContrast(chip), String(change)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      w.unmount();
      wrapper = undefined;
    }
  });
});
