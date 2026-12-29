import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { API_URL } from '../api.js';
import { useAuth } from '../auth/store.js';
import { useLocale } from '../locale.js';
import { degreeAudit } from '../audit/testing/fixtures.js';
import type { Theme } from '../shell/theme.js';
import '../styles.css';
import '../forced-colours.css';
import { axeFindings } from '../testing/axe.js';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { browserForcesColours, drawsRing, expectVisibleRing, forceColours, outlineOf } from '../testing/forced-colours.js';
import { setup } from '../testing/signed-in.js';
import { expectStillUnderThePointer, movedSince, settledLayout } from '../testing/steady.js';
import DashboardView from './DashboardView.vue';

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

async function render(change: number, audit: unknown = auditWithChange(change), drawn = '[data-test="stats"]') {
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
  await vi.waitFor(() => expect(wrapper?.find(drawn).exists()).toBe(true), { timeout: DRAWN_TIMEOUT_MS });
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
    await page.viewport(DESKTOP, HEIGHT);
    await parkPointerInTheBottomRightCorner();
  });
  afterEach(() => {
    delete document.documentElement.dataset.theme;
  });

  it.each(['en', 'vi'] as const)('keeps the dashboard cards and groups inside the page at 360 px in %s', async (lang) => {
    const phoneWidth = 360;
    await page.viewport(phoneWidth, HEIGHT);
    const w = await render(CHANGES[0]!);
    useLocale().set(lang);
    await flushPromises();
    const hero = w.get('.db-top').element.getBoundingClientRect();
    for (const card of w.findAll('.db-stat, .db-g')) {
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

  it.each(['en', 'vi'] as const)('gives each group one hue on the ring, in its row and in the terms, and no hue to the row that adds groups together (%s)', async (lang) => {
    const w = await render(CHANGES[0]!);
    useLocale().set(lang);
    await flushPromises();
    const hue = (el: Element) => getComputedStyle(el).getPropertyValue('--c');
    const rows = w.findAll('[data-test="group"]');
    expect(new Set(rows.map((row) => hue(row.element))).size).toBe(rows.length);
    const together = w.get('[data-test="together"]').element;
    expect(rows.map((row) => hue(row.element))).not.toContain(hue(together));
    expect(w.find('[class*="extra-"]').exists()).toBe(false);
  });

  it.each(['en', 'vi'] as const)('names every term with the words it shows, so a speech user can say them (%s)', async (lang) => {
    useLocale().set(lang);
    const w = await render(CHANGES[0]!);
    expect(w.findAll('button[data-term]').length).toBeGreaterThan(0);
    expect(w.findAll('.db-term.now').length).toBe(1);
    expect(await axeFindings(['label-content-name-mismatch', 'heading-order'])).toEqual([]);
  });

  it.each([DESKTOP, 360])('ends every figure of the groups on one line and puts every chevron on one column, whatever the nesting (%i px)', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render(CHANGES[0]!);
    const edges = (selector: string, side: 'left' | 'right') => [...new Set(w.findAll(selector).map((el) => Math.round(el.element.getBoundingClientRect()[side])))];
    expect(w.findAll('.db-groups .figure').length).toBeGreaterThan(w.findAll('.db-groups .row-chevron').length);
    expect(edges('.db-groups .figure', 'right')).toHaveLength(1);
    expect(edges('.db-groups .row-chevron', 'left')).toHaveLength(1);
  });

  it.each([DESKTOP, 360])('opens a group as a table whose columns stay on one line from the header down, starting where the card starts (%i px)', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render(CHANGES[0]!);
    const title = w.get('.db-g-title').element.getBoundingClientRect().left;
    expect(w.get('.db-groups .row-lead').element.getBoundingClientRect().left).toBeCloseTo(title, 0);
    await w.get('.db-g summary').trigger('click');
    const table = w.get('.db-g[open] .panel-table');
    const right = (el: Element) => Math.round(el.getBoundingClientRect().right);
    const [credits, grades] = table.findAll('thead .num').map((column) => right(column.element));
    for (const row of table.findAll('tbody tr')) expect(row.findAll('.num, td:last-child').slice(-2).map((cell) => right(cell.element))).toEqual([credits, grades]);
    expect(table.element.scrollWidth).toBeLessThanOrEqual(w.get('.db-g[open] .table-panel').element.clientWidth);
  });

  const termsOfUnequalLength = () => {
    const [first, second] = auditWithChange(CHANGES[0]!).terms;
    return degreeAudit({ terms: [first!, second!, { ...second!, term: { year: 2025, number: 2 as const }, attempts: first!.attempts.slice(0, 1) }] });
  };

  it.each([DESKTOP, 360])('moves nothing under the pointer (%i px)', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render(CHANGES[0]!, termsOfUnequalLength());
    const targets = ['.db-spark g', '.arc .hit', '.db-term.sel', '.db-terms-key span', '.db-g > summary', '.db-cur .row', '.db-attn a', '.db-scrub > button'];
    await expectStillUnderThePointer(w.element, targets.flatMap((selector) => w.findAll(selector).slice(0, 2).map((found) => found.element)));
  });

  it.each([DESKTOP, 360])('keeps every region one size when another term is chosen (%i px)', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await render(CHANGES[0]!, termsOfUnequalLength());
    const regions = () => w.findAll('.page-head, .db-scrub, section, .db-stat, .db-g, .db-term').map(({ element }) => element);
    const parked = new Map([...(await settledLayout(w.element))].filter(([element]) => regions().includes(element)));
    for (let step = 0; step < 3; step++) {
      await w.get('[data-test="previous-term"]').trigger('click');
      await settledLayout(w.element);
      expect(movedSince(parked), `${step + 1} terms back`).toEqual([]);
    }
  });

  it('leads a student without a transcript to one first task', async () => {
    const w = await render(CHANGES[0]!, degreeAudit({ terms: [] }), '[data-test="no-transcript"]');
    expect(w.findAll('a, button').map((control) => control.attributes('href'))).toEqual(['/transcript']);
  });

  it.each([1101, 1200, 1320, 360])('shows the whole GPA line at %i px', async (width) => {
    const base = auditWithChange(CHANGES[0]!);
    const [first, second] = base.terms;
    const third = { ...second!, term: { year: 2025, number: 2 as const } };
    await page.viewport(width, HEIGHT);
    const w = await render(CHANGES[0]!, degreeAudit({ terms: [first!, second!, third] }));
    const line = w.get('.db-spark').element.getBoundingClientRect();
    const card = w.get('[data-test="stats"]').element.getBoundingClientRect();
    expect(line.width).toBeGreaterThan(0);
    expect(line.left).toBeGreaterThanOrEqual(card.left);
    expect(line.right).toBeLessThanOrEqual(card.right);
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

  it('puts the elective mark under the name of every group that has one', async () => {
    const audit = auditWithChange(CHANGES[0]!);
    const w = await render(CHANGES[0]!, { ...audit, groups: audit.groups.map((group) => ({ ...group, name: 'Giáo dục đại cương' })) });
    const marks = w.findAll('[data-test="group-rule"]').map(({ element }) => element);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark.getBoundingClientRect().top).toBeGreaterThanOrEqual(mark.previousElementSibling!.getBoundingClientRect().bottom);
  });

  it('starts the courses of an open group under the name of the group', async () => {
    const w = await render(CHANGES[0]!);
    const group = w.findAll('[data-test="group"]').find((row) => row.find('.open-course').exists())!;
    await group.get('summary').trigger('click');
    await expect.poll(() => group.get('.open-course').element.getBoundingClientRect().width).toBeGreaterThan(0);
    expect(group.get('.open-course').element.getBoundingClientRect().left).toBeCloseTo(group.get('.row-name').element.getBoundingClientRect().left, 0);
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

    expect(textContrast(other.get('.row-name').element)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
    expect(textContrast(other.get('.figure > span').element)).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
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
    await page.viewport(DESKTOP, HEIGHT);
  });

  it('moves focus to the term picker, because the button is off once the term is the current one', async () => {
    const w = await render(CHANGES[0]!);
    const backToNow = () => w.get<HTMLButtonElement>('[data-test="back-to-now"]').element;
    await pressEnterOn(w.get('[data-test="previous-term"]').element);
    await expect.poll(() => backToNow().disabled).toBe(false);
    await pressEnterOn(backToNow());
    await expect.poll(() => backToNow().disabled).toBe(true);
    await expect.poll(focused).toBe('term-label');
  });
});
