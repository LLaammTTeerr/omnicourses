import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from './App.vue';
import { adminPrograms, curriculum, NO_GRANTS, PROGRAM_ADMIN } from './admin/testing/fixtures.js';
import { degreeAudit, GROUP_A } from './audit/testing/fixtures.js';
import { CALENDAR_MESSAGES } from './calendar/messages.js';
import { calendar, event, REGISTRATION } from './calendar/testing/fixtures.js';
import { NOT_STARTED } from './onboarding/api.js';
import CapMeter from './plans/CapMeter.vue';
import { PLANNER_MESSAGES } from './plans/messages.js';
import { CURRICULUM, course, plan, PLAN_ID, report, summary } from './plans/testing/fixtures.js';
import type { SharedPlan } from './sharing/api.js';
import './styles.css';
import './forced-colours.css';
import { mockApi, sentBody, status } from './testing/fetch.js';
import { browserForcesColours, forceColours } from './testing/forced-colours.js';
import { setup } from './testing/signed-in.js';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 800;
const IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const PROGRAMS = [{ ...CURRICULUM.program, cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }];
const LOAD = { term: { year: 2026, number: 1 as const }, kind: 'main' as const, credits: 8, caps: { min: 10, max: 22 } };
const METER = { fill: 45, from: 45, to: 60, min: 35, minLabel: 10, max: 78, maxLabel: 22 };

let wrapper: VueWrapper | undefined;

async function open(path: string, routes: Record<string, unknown> = {}, options: Parameters<typeof setup>[1] = {}) {
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /health': { status: 'ok', database: 'up' },
    'GET /programs': { programs: PROGRAMS },
    'GET /notifications/unread-count': { unread: 0 },
    'GET /notifications': { notifications: [], nextBefore: null },
    'GET /academic-calendar': calendar([]),
    'GET /auth/sessions': [],
    'GET /plans': { plans: [] },
    'GET /users/me/onboarding': NOT_STARTED,
    'PUT /users/me/onboarding': (init: RequestInit) => Response.json(sentBody(init)),
    ...routes,
  });
  const { pinia, router } = await setup(path, options);
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  return wrapper;
}

async function drawn(selector: string): Promise<HTMLElement> {
  await expect.poll(() => wrapper!.find(selector).exists()).toBe(true);
  return wrapper!.get<HTMLElement>(selector).element;
}

function systemColour(keyword: 'Canvas' | 'CanvasText' | 'Highlight' | 'HighlightText'): string {
  const probe = document.body.appendChild(document.createElement('span'));
  probe.style.forcedColorAdjust = 'none';
  probe.style.color = keyword;
  const colour = getComputedStyle(probe).color;
  probe.remove();
  return colour;
}

async function selected(current: Element, other: Element): Promise<void> {
  await expect.poll(() => getComputedStyle(current).backgroundColor).toBe(systemColour('Highlight'));
  expect(getComputedStyle(current).color).toBe(systemColour('HighlightText'));
  expect(getComputedStyle(current).forcedColorAdjust).toBe('none');
  expect(getComputedStyle(other).backgroundColor).not.toBe(systemColour('Highlight'));
}

function outlined(el: Element): void {
  const style = getComputedStyle(el);
  expect(style.borderTopStyle).toBe('solid');
  expect(Number.parseFloat(style.borderTopWidth)).toBeGreaterThan(0);
  expect(style.borderTopColor).toBe(systemColour('CanvasText'));
}

function visibleMeter(track: Element, fill: Element): void {
  outlined(track);
  expect(getComputedStyle(track).backgroundColor).toBe(systemColour('Canvas'));
  expect(getComputedStyle(fill).backgroundColor).toBe(systemColour('Highlight'));
}

function calendarLabelFits(card: HTMLElement): HTMLElement {
  const label = card.querySelector<HTMLElement>('.forced-colours-label')!;
  const title = card.querySelector<HTMLElement>('.event-title')!;
  expect(label.textContent?.trim()).toBe(CALENDAR_MESSAGES.vi.kinds.registration);
  const labelBox = label.getBoundingClientRect();
  const titleBox = title.getBoundingClientRect();
  expect(labelBox.height).toBeGreaterThan(0);
  expect(labelBox.bottom).toBeLessThanOrEqual(titleBox.top);
  expect(labelBox.width).toBeGreaterThan(titleBox.width);
  expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth);
  expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
  return label;
}

describe.skipIf(!browserForcesColours)('forced-colours states and indicators', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem('oc-dashboard-intro', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(IN_VIETNAM);
    await page.viewport(DESKTOP, HEIGHT);
    await forceColours(true);
  });

  afterEach(async () => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    await forceColours(false);
  });

  it.each([[DESKTOP, '.nav'], [PHONE, '.tabbar']] as const)('marks the current page in the %i px navigation', async (width, nav) => {
    await page.viewport(width, HEIGHT);
    await open('/dashboard', { 'GET /users/me/audit': degreeAudit() });
    await selected(await drawn(`${nav} [aria-current="page"]`), await drawn(`${nav} a:not([aria-current])`));
  });

  it('marks the current page and its icon in the phone More dialog', async () => {
    await page.viewport(PHONE, HEIGHT);
    await open('/calendar');
    (await drawn('[data-test="more"]')).click();
    const sheet = document.getElementById('more-sheet')!;
    await expect.poll(() => sheet.matches('dialog[open]')).toBe(true);
    const current = sheet.querySelector('[aria-current="page"]')!;
    await selected(current, sheet.querySelector('.more-list a:not([aria-current])')!);
    expect(getComputedStyle(current.querySelector('.icon')!).color).toBe(systemColour('HighlightText'));
  });

  it('distinguishes the active admin section and the open requirement group', async () => {
    await open('/admin/curriculum', {
      'GET /admin/grants': PROGRAM_ADMIN,
      'GET /admin/programs': { programs: [adminPrograms().programs[1]] },
      'GET /programs/ZZPROG/curricula/2024': curriculum(),
    });
    await selected(await drawn('.admin-tabs [aria-current="page"]'), await drawn('.admin-tabs a:not([aria-current])'));
    (await drawn('[data-test="group-open"]')).click();
    await selected(await drawn('[data-test="group-open"][aria-expanded="true"]'), await drawn('[data-test="group-open"][aria-expanded="false"]'));
  });

  it('distinguishes the selected language in Settings', async () => {
    await open('/settings');
    await selected(await drawn('.seg button[lang][aria-pressed="true"]'), await drawn('.seg button[lang][aria-pressed="false"]'));
  });

  it('distinguishes the selected cohort and term option in onboarding', async () => {
    const w = await open('/onboarding', {}, { onboarded: NOT_STARTED });
    (await drawn('[data-test="program-APCS"]')).click();
    await w.get('form').trigger('submit');
    (await drawn('[data-test="cohort-2024"]')).click();
    await selected(await drawn('[data-test="cohort-2024"]'), await drawn('[data-test="cohort-2025"]'));
    await w.get('form').trigger('submit');
    (await drawn('[role="combobox"]')).click();
    await selected(await drawn('.ui-select-list [aria-selected="true"]'), await drawn('.ui-select-list [aria-selected="false"]'));
  });

  it('keeps the selected dashboard term distinct from keyboard focus', async () => {
    await open('/dashboard', { 'GET /users/me/audit': degreeAudit() });
    (await drawn('[data-test="term-label"]')).focus();
    await userEvent.keyboard('{Enter}');
    const current = await drawn('.db-tpick [aria-selected="true"]');
    const other = await drawn('.db-tpick [aria-selected="false"]');
    await selected(current, other);
    expect(document.activeElement).toBe(current);
    expect(getComputedStyle(current).outlineColor).toBe(systemColour('HighlightText'));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).not.toBe(current);
    await selected(current, other);
  });

  it('draws dashboard progress tracks, group dots and a patterned in-progress key', async () => {
    const audit = degreeAudit();
    const past = audit.terms[0]!;
    past.attempts.push({ code: 'ZZ202', name: 'Học phần thử', result: 'graded', grade: 4.5, passed: false, inProgress: false, credits: 4, requirementGroupId: GROUP_A });
    await open('/dashboard', {
      'GET /users/me/audit': audit,
      'GET /plans': { plans: [summary()] },
      [`GET /plans/${PLAN_ID}`]: plan([{ term: { year: 2027, number: 1 }, placements: [course('ZZ202')] }]),
      [`GET /plans/${PLAN_ID}/issues`]: report(),
    });
    visibleMeter(await drawn('.db-bar'), await drawn('.db-bar .d'));
    outlined(await drawn('.db-key i'));
    const stripe = getComputedStyle(await drawn('.db-legend .cur')).backgroundImage;
    expect(stripe).toContain('repeating-linear-gradient');
    expect(getComputedStyle(await drawn('.db-legend .left')).backgroundColor).toBe(systemColour('Canvas'));
    const courseLabels = await drawn('.db-term .term-course-labels');
    expect(courseLabels.textContent).toContain('ZZ101');
    expect(courseLabels.textContent).toContain('Kiến thức Math');
    expect(getComputedStyle(courseLabels).display).toBe('grid');
    for (const strip of ['.db-term .cells', '.db-terms-key']) {
      const planned = getComputedStyle(await drawn(`${strip} .todo`));
      const failed = getComputedStyle(await drawn(`${strip} .fail`));
      expect(planned.borderTopStyle).toBe('dashed');
      expect(failed.borderTopStyle).toBe('solid');
      expect(failed.borderTopWidth).toBe('2px');
      expect(planned.borderTopColor).toBe(systemColour('CanvasText'));
      expect(failed.borderTopColor).toBe(systemColour('CanvasText'));
    }
  });

  it('distinguishes calendar modes, ranges and dates and names event kinds when their colour is absent', async () => {
    const other = event({ id: 'zz-other', kind: 'holiday', startsOn: '2026-11-10', title: 'Ngày nghỉ thử' });
    await page.viewport(PHONE, HEIGHT);
    await open('/calendar', { 'GET /academic-calendar': calendar([REGISTRATION, other]) });
    const week = await drawn('[data-test="tab-week"]');
    const month = await drawn('[data-test="tab-month"]');
    await selected(week, month);
    week.focus();
    expect(getComputedStyle(week).outlineColor).toBe(systemColour('CanvasText'));
    (await drawn('[data-test="range"]')).click();
    await selected(await drawn('.cal-picker [aria-selected="true"]'), await drawn('.cal-picker [aria-selected="false"]'));
    await userEvent.keyboard('{Escape}');
    const first = await drawn(`.cal-ev[title="${REGISTRATION.title}"]:not(.cont)`);
    const unselected = await drawn(`.cal-ev[title="${other.title}"]`);
    expect(getComputedStyle(unselected.querySelector('.code i')!).backgroundColor).toBe(systemColour('CanvasText'));
    first.click();
    await selected(first, unselected);
    expect(getComputedStyle(first.querySelector('.code i')!).backgroundColor).toBe(systemColour('HighlightText'));
    expect(getComputedStyle(first.querySelector('.room')!).color).toBe(systemColour('HighlightText'));
    const kind = first.querySelector<HTMLElement>('.code span')!;
    expect(kind.scrollWidth).toBeLessThanOrEqual(kind.clientWidth);
    const continued = await drawn('.cal-ev.cont');
    expect(getComputedStyle(continued.querySelector('i')!).backgroundColor).toBe(systemColour('HighlightText'));
    calendarLabelFits(continued);
    month.click();
    await selected(month, week);
    const chip = await drawn(`.cal-chip[title="${REGISTRATION.title}"]`);
    const otherChip = await drawn(`.cal-chip[title="${other.title}"]`);
    expect(getComputedStyle(chip.querySelector('i')!).backgroundColor).toBe(systemColour('HighlightText'));
    otherChip.click();
    await selected(otherChip, chip);
    expect(getComputedStyle(chip.querySelector('i')!).backgroundColor).toBe(systemColour('CanvasText'));
    expect(getComputedStyle(otherChip.querySelector('i')!).backgroundColor).toBe(systemColour('HighlightText'));
    const label = calendarLabelFits(chip);
    await forceColours(false);
    expect(getComputedStyle(label).display).toBe('none');
  });

  it('distinguishes the Explorer All filter from the group filters', async () => {
    await open('/explorer', {
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /programs/APCS/curricula/2024/standing': { courses: [] },
    });
    await selected(await drawn('.ex-tools .chip[aria-pressed="true"]'), await drawn('.ex-tools .chip[aria-pressed="false"]'));
  });

  it('distinguishes the planner All filter, shows the credit cap and keeps the tile group marker visible', async () => {
    await open(`/plans/${PLAN_ID}`, {
      [`GET /plans/${PLAN_ID}`]: plan([{ term: LOAD.term, placements: [course('ZZ101')] }]),
      [`GET /plans/${PLAN_ID}/issues`]: report({ terms: [LOAD] }),
      'GET /plans': { plans: [summary()] },
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/transcript': { rows: [] },
      'GET /users/me/audit': status(409, { code: 'onboarding_required' }),
    });
    await selected(await drawn('.pool-chips .chip[aria-pressed="true"]'), await drawn('.pool-chips .chip[aria-pressed="false"]'));
    visibleMeter(await drawn('.cap .track'), await drawn('.cap .fill'));
    const ticks = wrapper!.findAll('.cap.in-editor .tick');
    expect(ticks).toHaveLength(2);
    for (const tick of ticks) expect(getComputedStyle(tick.element).backgroundColor).toBe(systemColour('CanvasText'));

    const cap = await drawn('.cap.in-editor');
    const projection = await drawn('.cap.in-editor .pre');
    cap.classList.add('preview');
    expect(getComputedStyle(projection).animationName).toBe('none');
    expect(getComputedStyle(projection).opacity).toBe('1');
    expect(getComputedStyle(projection).backgroundImage).toMatch(/^repeating-linear-gradient\(135deg/);
    projection.classList.add('minus');
    expect(getComputedStyle(projection).backgroundImage).toMatch(/^repeating-linear-gradient\(45deg/);
    expect(getComputedStyle(projection).opacity).toBe('1');

    const marker = getComputedStyle(await drawn('[data-test="tile-ZZ101"]'), '::before');
    expect(marker.backgroundColor).toBe(systemColour('CanvasText'));
  });

  it.each([
    ['under', 'load_below_minimum'],
    ['over', 'load_above_maximum'],
  ] as const)('draws the shared cap meter and labels an %s-cap load', async (cap, code) => {
    wrapper = mount(CapMeter, {
      props: { variant: 'shared', cap, meter: METER },
      attachTo: document.body,
      global: { plugins: [createPinia()] },
    });
    visibleMeter(await drawn('.cap .track'), await drawn('.cap .fill'));
    const label = await drawn('.cap-state');
    const ticks = wrapper!.findAll('.cap.in-shared .tick');
    expect(ticks).toHaveLength(2);
    for (const tick of ticks) expect(getComputedStyle(tick.element, '::before').backgroundColor).toBe(systemColour('CanvasText'));
    expect(label.textContent?.trim()).toBe(PLANNER_MESSAGES.vi.issueTitle[code]);
    expect(getComputedStyle(label).display).not.toBe('none');
  });

  it('names the colour group on a shared slot and leaves an unclassified course unlabelled', async () => {
    const token = 'zz-shared';
    const shared: SharedPlan = {
      name: 'Lộ trình thử',
      ownerName: null,
      curriculum: CURRICULUM,
      updatedAt: '2026-11-12T03:00:00Z',
      terms: [{
        term: LOAD.term,
        kind: 'main',
        credits: 8,
        caps: LOAD.caps,
        placements: [
          { kind: 'course', courseCode: 'ZZ101', nameVi: 'Học phần thử', nameEn: null, credits: 4, requirementGroupName: null, requirementGroupNameEn: null },
          { kind: 'slot', courseCode: null, nameVi: null, nameEn: null, credits: 4, requirementGroupName: 'Khóa luận tốt nghiệp', requirementGroupNameEn: null },
        ],
      }],
      issues: [],
      issueCodesNotShown: [],
    };
    await open(`/shared/${token}`, { [`GET /shared-plans/${token}`]: shared }, { signedIn: false });
    const slot = await drawn('[data-test="placement-slot"]');
    const label = slot.querySelector<HTMLElement>('.forced-colours-label');
    expect(label?.textContent?.trim()).toBe('Khóa luận');
    expect(getComputedStyle(label!).display).not.toBe('none');
    expect((await drawn('[data-test="placement-ZZ101"]')).querySelector('.forced-colours-label')).toBeNull();
    await forceColours(false);
    expect(getComputedStyle(label!).display).toBe('none');
  });

  it('draws the password strength meter and retains its textual strength', async () => {
    const w = await open('/sign-up', {}, { signedIn: false, onboarded: null });
    await drawn('#sign-up-password-strength');
    await w.get('input[type="password"]').setValue('Synthetic!445511');
    visibleMeter(await drawn('.meter'), await drawn('.meter > i'));
    expect(w.get('[data-test="strength"]').text()).toMatch(/mạnh/i);
  });
});
