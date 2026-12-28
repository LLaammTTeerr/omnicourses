import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { API_URL } from '../api.js';
import { useAuth } from '../auth/store.js';
import { useLocale } from '../locale.js';
import { degreeAudit } from '../audit/testing/fixtures.js';
import type { Theme } from '../shell/theme.js';
import '../styles.css';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { browserForcesColours, drawsRing, expectVisibleRing, forceColours, outlineOf } from '../testing/forced-colours.js';
import { setup } from '../testing/signed-in.js';
import DashboardView from './DashboardView.vue';

const INTRO_KEY = 'oc-dashboard-intro';
const THEMES: readonly Theme[] = ['light', 'dark'];
const CHANGES = [0.12, -0.12];
const TEXT_CONTRAST_MIN = 4.5;
const DESKTOP = 1280;
const PHONE = 360;
const PAST_YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024];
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

function inProgress() {
  const base = degreeAudit();
  const first = base.terms[0]!;
  const attempt = { ...first.attempts[0]!, code: 'ZZ414', result: 'in_progress' as const, passed: false, inProgress: true };
  return degreeAudit({ terms: [first, { ...first, term: { year: 2026, number: 1 as const }, inProgressCourseCodes: ['ZZ414'], attempts: [attempt] }] });
}

async function render(change: number, audit: unknown = auditWithChange(change)) {
  let markAuditServed = () => {};
  const auditServed = new Promise<void>((resolve) => (markAuditServed = resolve));
  const routes = {
    'GET /users/me/audit': () => {
      markAuditServed();
      return Response.json(audit);
    },
    'GET /plans': { plans: [] },
    'GET /notifications': { notifications: [], nextBefore: null },
    'GET /academic-calendar': { events: [] },
  };
  const fetchSpy = mockApi(routes);
  const app = await setup('/dashboard');
  wrapper = mount(DashboardView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await auditServed;
  await vi.waitFor(() => expect(wrapper?.find('.db-top').exists()).toBe(true), { timeout: DRAWN_TIMEOUT_MS });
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
    delete document.documentElement.dataset.theme;
  });

  it.each(['en', 'vi'] as const)('keeps the dashboard cards and legend inside the page at 360 px in %s', async (lang) => {
    const phoneWidth = 360;
    await page.viewport(phoneWidth, HEIGHT);
    const w = await render(CHANGES[0]!);
    useLocale().set(lang);
    await flushPromises();
    const hero = w.get('.db-top').element.getBoundingClientRect();
    for (const card of w.findAll('.db-stat, .db-key')) {
      const rect = card.element.getBoundingClientRect();
      expect(rect.left).toBeGreaterThanOrEqual(hero.left);
      expect(rect.right).toBeLessThanOrEqual(hero.right);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(phoneWidth);
  });

  it('breaks a long name without spaces instead of widening the page', async () => {
    const phoneWidth = 360;
    await page.viewport(phoneWidth, HEIGHT);
    await render(CHANGES[0]!);
    useAuth().user = { ...useAuth().user!, displayName: 'z'.repeat(90) };
    await flushPromises();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(phoneWidth);
  });

  it.each(['en', 'vi'] as const)('uses unique swatches and the same curriculum names in both legends in %s', async (lang) => {
    const base = auditWithChange(CHANGES[0]!);
    const math = base.groups.find((group) => group.nameEn?.includes('Math')) ?? base.groups[1]!;
    const coreMath = { ...math, name: 'Toán học - Bắt buộc', nameEn: 'Compulsory Mathematics' };
    const electives = { ...math, id: 'zz-math-b', name: 'Toán học (B) - Tự chọn', nameEn: 'Elective Mathematics (B)', courses: [] };
    const combinedMinimums = [{ ...base.combinedMinimums[0]!, name: 'Kiến thức tự chọn', groupIds: [electives.id] }];
    const w = await render(CHANGES[0]!, degreeAudit({ ...base, groups: [coreMath, electives], combinedMinimums }));
    useLocale().set(lang);
    await flushPromises();
    const labels = lang === 'en'
      ? ['Compulsory Mathematics', 'Elective Mathematics (B)', 'Kiến thức tự chọn']
      : ['Toán học - Bắt buộc', 'Toán học (B) - Tự chọn', 'Kiến thức tự chọn'];
    const ring = w.findAll('.db-key a');
    const byTerm = w.findAll('.db-terms-key > [class^="g-"]');
    expect(ring.map((item) => item.text())).toEqual(labels);
    expect(byTerm.map((item) => item.text())).toEqual(labels);
    const swatches = ring.map((item) => getComputedStyle(item.get('i').element).backgroundColor);
    expect(new Set(swatches).size).toBe(labels.length);
    expect(byTerm.map((item) => getComputedStyle(item.get('i').element).backgroundColor)).toEqual(swatches);
  });

  it('shows Import transcript in By term only before the first transcript', async () => {
    const withTranscript = await render(CHANGES[0]!);
    expect(withTranscript.find('.db-terms-card a[href="/transcript"]').exists()).toBe(false);
    withTranscript.unmount();
    const withoutTranscript = await render(CHANGES[0]!, degreeAudit({ terms: [] }));
    expect(withoutTranscript.find('.db-terms-card a[href="/transcript"]').exists()).toBe(true);
  });

  describe('keyboard focus on the terms', () => {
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

    it('shows on the selected term of the picker as on any other term', async () => {
      const selected = await openTermPicker();
      const focusedSelected = background(selected);

      const other = await focusNextTerm(selected);

      expect(focusedSelected).toBe(background(other));
      expect(focusedSelected).not.toBe(background(selected));
    });

    it('shows on the selected term of the strip as on any other term', async () => {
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

    it.each(THEMES)('rings the focused term of the picker at 3:1, selected or not (%s)', async (theme) => {
      document.documentElement.dataset.theme = theme;
      const selected = await openTermPicker();
      await expectVisibleRing(selected, 'selected term');

      await expectVisibleRing(await focusNextTerm(selected), 'other term');
    });

    it('leaves a hovered term of the picker without a ring', async () => {
      const selected = await openTermPicker();
      const other = [...document.querySelectorAll<HTMLElement>('#db-tpick [role="option"]')].find((option) => option !== selected)!;

      await userEvent.hover(other);

      await expect.poll(() => other.matches(':hover')).toBe(true);
      expect(outlineOf(other)).not.toSatisfy(drawsRing);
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

  it.each(['{Enter}', ' ', 'click'])('shows a past term of the strip and stays on the dashboard (%s)', async (key) => {
    const w = await render(CHANGES[0]!, inProgress());
    await expect.poll(() => w.find('[data-test="terms"] .db-term').exists()).toBe(true);
    const past = w.get('[data-test="terms"] .db-term').element as HTMLElement;
    const visited: string[] = [];
    w.vm.$router.beforeEach((to) => {
      visited.push(to.path);
    });
    if (key === 'click') await userEvent.click(past);
    else {
      past.focus();
      await userEvent.keyboard(key);
    }

    await expect.poll(() => w.find('[data-test="back-to-now"]').exists()).toBe(true);
    await flushPromises();
    expect(visited).toEqual([]);
  });

  it('hatches the cells of a course in progress in the strip', async () => {
    const w = await render(CHANGES[0]!, inProgress());
    await vi.waitFor(() => expect(w.find('[data-test="terms"] .cells i.cur').exists()).toBe(true), { timeout: DRAWN_TIMEOUT_MS });

    expect(getComputedStyle(w.get('[data-test="terms"] .cells i.cur').element).backgroundImage).toContain('repeating-linear-gradient');
  });

  it.each(THEMES)('keeps the other requirement groups readable while a group is highlighted (%s, #617)', async (theme) => {
    document.documentElement.dataset.theme = theme;
    const w = await render(CHANGES[0]!);
    await expect.poll(() => w.findAll('[data-test="group"] > summary').length).toBeGreaterThan(1);
    const groups = w.findAll('[data-test="group"] > summary');
    await userEvent.hover(groups[0]!.element);
    await expect.poll(() => groups[0]!.element.parentElement?.classList.contains('on')).toBe(true);
    const other = groups[1]!;
    await Promise.all(other.element.parentElement!.getAnimations().map((animation) => animation.finished));

    expect(textContrast(other.get('.nm').element)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    expect(textContrast(other.get('.cnt').element)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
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

describe('DashboardView in a real browser: the term strip on a phone', () => {
  beforeEach(async () => {
    sessionStorage.setItem(INTRO_KEY, '1');
    await page.viewport(PHONE, HEIGHT);
  });

  it('opens at the current term without moving the page or the focus', async () => {
    const past = degreeAudit().terms[0]!;
    const terms = PAST_YEARS.map((year) => ({ ...past, term: { year, number: 1 as const } }));
    const w = await render(CHANGES[0]!, degreeAudit({ terms }));
    await expect.poll(() => w.find('.db-term.now').exists()).toBe(true);
    const strip = w.get('[data-test="terms"]').element as HTMLElement;
    const now = w.get('.db-term.now').element;
    await expect.poll(() => strip.scrollLeft).toBeGreaterThan(0);
    expect(now.getBoundingClientRect().left).toBeGreaterThanOrEqual(strip.getBoundingClientRect().left);
    expect(now.getBoundingClientRect().right).toBeLessThanOrEqual(strip.getBoundingClientRect().right);
    expect(window.scrollY).toBe(0);
    expect(document.activeElement).toBe(document.body);
  });
});

describe('DashboardView in a real browser: where focus goes from "Back to now" (APG dialog pattern, note 2)', () => {
  beforeEach(async () => {
    sessionStorage.setItem(INTRO_KEY, '1');
    await page.viewport(DESKTOP, HEIGHT);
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
