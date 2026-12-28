import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { nextTick, type App as VueApp } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { ACCESS_MANAGER, accessPrograms, adminPrograms, curriculum, grants, NO_GRANTS, OTHER_USER_ID, PROGRAM_ADMIN } from './admin/testing/fixtures.js';
import { createOmniCourseApp } from './app.js';
import { auditWithCourseInProgress, course as auditCourse, degreeAudit, group, inProgressRow } from './audit/testing/fixtures.js';
import { ADVISOR_MESSAGES } from './advisor/messages.js';
import { DASHBOARD_MESSAGES } from './dashboard/messages.js';
import { CONSENTED } from './advisor/testing/fixtures.js';
import { calendar, event } from './calendar/testing/fixtures.js';
import { SESSION_STORAGE_KEY } from './auth/store.js';
import { authResult, user } from './auth/testing/fixtures.js';
import { LANG_STORAGE_KEY, type Lang } from './locale.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { PLANNER_MESSAGES } from './plans/messages.js';
import { course, CURRICULUM, issue, listItem, plan, PLAN_ID, report } from './plans/testing/fixtures.js';
import { createAppRouter } from './router.js';
import { mockApi, status } from './testing/fetch.js';
import { HEALTHY } from './testing/health.js';

const TEXT_SPACING_OVERRIDE = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p, li, dd, dt { margin-bottom: 2em !important; }
`;
const OVERFLOW_TOLERANCE_PX = 1;
const DESKTOP_WIDTH = 1280;
const PHONE_WIDTH = 360;
const WIDE_PHONE_WIDTH = 430;
const NARROW_PHONE_WIDTH = 320;
const VIEWPORT_HEIGHT = 800;
const WIDTHS = [DESKTOP_WIDTH, PHONE_WIDTH];
const LANGS: readonly Lang[] = ['en', 'vi'];

const LONG_DISPLAY_NAME = 'Test Student With A Long Display Name';
const GRADUATION_GROUP_ID = '00000000-0000-4000-8000-000000000a0f';
const PLAN_VIOLATIONS = 9;
const BASE_AUDIT = degreeAudit();
const AUDIT = degreeAudit({ groups: [...BASE_AUDIT.groups, group(GRADUATION_GROUP_ID, 'Kiến thức tốt nghiệp', { requiredCredits: 10, remainingCredits: 10 })] });
const PLAN_ISSUES = report({ issues: Array.from({ length: PLAN_VIOLATIONS }, () => issue({ code: 'not_offered', kind: 'violation', term: { year: 2027, number: 1 } })) });

const STUDENT_ROUTES = {
  'GET /admin/grants': NO_GRANTS,
  'GET /users/me/audit': AUDIT,
  'GET /users/me/onboarding': onboarding(),
  'GET /plans': { plans: [listItem()] },
  [`GET /plans/${PLAN_ID}`]: plan(),
  [`GET /plans/${PLAN_ID}/issues`]: PLAN_ISSUES,
  'GET /notifications': { notifications: [], nextBefore: null },
  'GET /notifications/unread-count': { unread: 0 },
  'GET /academic-calendar': { events: [] },
};
const PLAN_CURRICULUM = { 'GET /programs/APCS/curricula/2024': CURRICULUM, 'GET /users/me/transcript': { rows: [] } };
const PLAN_WITH_ELECTIVE = { [`GET /plans/${PLAN_ID}`]: plan([{ term: { year: 2026, number: 1 }, placements: [course('ZZ414')] }]) };
const VISITOR_ROUTES = { 'GET /health': HEALTHY, 'GET /guides': { guides: [] } };
const PROGRAM_ADMIN_ROUTES = {
  'GET /admin/grants': PROGRAM_ADMIN,
  'GET /admin/programs': { programs: [adminPrograms().programs[1]] },
  'GET /programs/ZZPROG/curricula/2024': curriculum(),
  'GET /notifications/unread-count': { unread: 0 },
};

interface Screen {
  path: string;
  lang: Lang;
  width: number;
  routes: Record<string, unknown>;
  signedIn?: boolean;
}

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;
let spacing: HTMLStyleElement | undefined;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  spacing = document.createElement('style');
  spacing.textContent = TEXT_SPACING_OVERRIDE;
  document.head.append(spacing);
});
afterEach(() => {
  app?.unmount();
  host?.remove();
  spacing?.remove();
  app = host = spacing = undefined;
  sessionStorage.clear();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function open({ path, lang, width, routes, signedIn = true }: Screen): Promise<void> {
  await page.viewport(width, VIEWPORT_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  if (signedIn) sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
  mockApi({ 'POST /auth/refresh': () => Response.json(authResult({ user: user({ displayName: LONG_DISPLAY_NAME }) })), ...routes });
  const router = createAppRouter(createMemoryHistory());
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  await router.push(path);
  await router.isReady();
}

function textRange(element: Element): Range {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range;
}

const textBox = (element: Element) => textRange(element).getBoundingClientRect();
const transitionsEnd = (...elements: Element[]) => Promise.all(elements.flatMap((element) => element.getAnimations()).map((a) => a.finished));
const lineCount = (element: Element) => new Set([...textRange(element).getClientRects()].map((rect) => Math.round(rect.top))).size;

function overhang(inner: DOMRect, outer: DOMRect): number {
  return Math.max(outer.left - inner.left, inner.right - outer.right, outer.top - inner.top, inner.bottom - outer.bottom);
}

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function expectWhole(text: Element, control: Element): void {
  const what = text.textContent?.trim() || control.getAttribute('aria-label');
  expect.soft(text.scrollWidth - text.clientWidth, `${what}: clipped sideways`).toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
  expect.soft(text.scrollHeight - text.clientHeight, `${what}: clipped vertically`).toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
  expect.soft(overhang(textBox(text), control.getBoundingClientRect()), `${what}: runs out of its control`).toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
}

function expectNoSidewaysScroll(): void {
  expect.soft(document.documentElement.scrollWidth, 'the page scrolls sideways').toBeLessThanOrEqual(window.innerWidth);
}

const all = (selector: string) => [...document.querySelectorAll(selector)];

const NARROW_RAIL_WIDTH = 72;

describe('text spaced as wide as WCAG 2.2 SC 1.4.12 lets a reader set it', () => {
  it.each(LANGS)('keeps each phone tab label inside its control, and the brand mark clear of the buttons with its name kept for screen readers, at 360 px (%s)', async (lang) => {
    await open({ path: '/dashboard', lang, width: PHONE_WIDTH, routes: STUDENT_ROUTES });
    await expect.poll(() => all('.tabbar > :is(a, button)').length).toBeGreaterThan(0);
    await document.fonts.ready;

    for (const tab of all('.tabbar > :is(a, button)')) expectWhole(tab.querySelector('span')!, tab);
    const brand = document.querySelector('.mobile-top .brand')!;
    const name = brand.querySelector('.name')!;
    const mark = brand.querySelector('.logo')!.getBoundingClientRect();
    await expect.element(page.elementLocator(brand)).toHaveAccessibleName('OmniCourse');
    expect.soft(getComputedStyle(name).clipPath, 'the name is hidden from sight').toBe('inset(50%)');
    expect.soft(overhang(mark, brand.getBoundingClientRect()), 'the mark runs out of its link').toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
    expect.soft(overlaps(mark, document.querySelector('.mobile-top .end')!.getBoundingClientRect()), 'the mark runs under the buttons beside it').toBe(false);
    expectNoSidewaysScroll();
  });

  it.each(LANGS)('shows the whole brand name in the phone header at 430 px (%s)', async (lang) => {
    await open({ path: '/dashboard', lang, width: WIDE_PHONE_WIDTH, routes: STUDENT_ROUTES });
    await expect.poll(() => all('.mobile-top .brand').length).toBe(1);
    await document.fonts.ready;

    const brand = document.querySelector('.mobile-top .brand')!;
    const name = brand.querySelector('.name')!;
    expect(getComputedStyle(name).clipPath).toBe('none');
    expectWhole(name, brand);
    expect.soft(overlaps(textBox(name), document.querySelector('.mobile-top .end')!.getBoundingClientRect()), 'OmniCourse runs under the buttons beside it').toBe(false);
    expectNoSidewaysScroll();
  });

  it.each(LANGS)('shows the whole account name in the sidebar at 1280 px (%s)', async (lang) => {
    await open({ path: '/dashboard', lang, width: DESKTOP_WIDTH, routes: STUDENT_ROUTES });
    await expect.poll(() => document.querySelector('.side .me b')?.textContent).toBe(LONG_DISPLAY_NAME);
    await document.fonts.ready;

    const account = document.querySelector('.side .me')!;
    expectWhole(account.querySelector('b')!, account);
  });

  it('keeps the account name in the same lines while the rail narrows and opens, so the row never changes height', async () => {
    await open({ path: '/dashboard', lang: 'en', width: DESKTOP_WIDTH, routes: STUDENT_ROUTES });
    await expect.poll(() => document.querySelector('.side .me b')?.textContent).toBe(LONG_DISPLAY_NAME);
    await document.fonts.ready;
    const account = document.querySelector('.side .me')!;
    const name = account.querySelector('b')!;
    const rail = document.querySelector('.side')!;
    const railButton = rail.querySelector<HTMLButtonElement>('.collapse-toggle')!;
    const frame = document.querySelector('.frame')!;
    const shape = () => [lineCount(name), account.getBoundingClientRect().height];
    const whenOpen = shape();
    expect(whenOpen[0]).toBeGreaterThan(1);

    railButton.click();
    await nextTick();
    expect(shape(), 'while the rail narrows').toEqual(whenOpen);
    await transitionsEnd(frame);
    expect(rail.getBoundingClientRect().width).toBe(NARROW_RAIL_WIDTH);
    expect(shape(), 'in the narrow rail').toEqual(whenOpen);

    railButton.click();
    await nextTick();
    expect(shape(), 'while the rail opens').toEqual(whenOpen);
    await transitionsEnd(frame);
    expect(shape(), 'in the open rail').toEqual(whenOpen);
    expectWhole(name, account);
  });

  describe.each(WIDTHS)('on the dashboard at %i px', (width) => {
    it.each(LANGS)('shows every attention title, group name and group key whole (%s)', async (lang) => {
      await open({ path: '/dashboard', lang, width, routes: STUDENT_ROUTES });
      await expect.poll(() => document.querySelector('.db-attn .tl span')?.textContent).toBe(DASHBOARD_MESSAGES[lang].problems(PLAN_VIOLATIONS));
      await expect.poll(() => all('[data-test="group"]').length).toBe(AUDIT.groups.length);
      await document.fonts.ready;

      for (const item of all('.db-attn a')) expectWhole(item.querySelector('.copy b')!, item);
      for (const summary of all('[data-test="group"] summary')) expectWhole(summary.querySelector('.row-name')!, summary);
      for (const key of all('.panel-foot .link')) expectWhole(key.querySelector('span')!, key);
      expectNoSidewaysScroll();
    });
  });

  it.each(LANGS)('keeps the projected averages inside their panel at 360 px (%s)', async (lang) => {
    await open({
      path: '/grades', lang, width: PHONE_WIDTH,
      routes: {
        ...STUDENT_ROUTES,
        'GET /users/me/audit': auditWithCourseInProgress(null, { classification: 'good' }),
        'GET /users/me/transcript': { rows: [inProgressRow()] },
        'POST /users/me/audit/preview': auditWithCourseInProgress(9.5, { classification: 'very_good' }),
      },
    });
    await userEvent.fill(page.getByRole('textbox', { name: inProgressRow().courseCode, exact: false }), '9');
    await expect.poll(() => all('[data-test="what-if-said"]').length).toBe(1);
    await document.fonts.ready;

    const averages = document.querySelector('[data-test="what-if"] table')!;
    expect.soft(overhang(averages.getBoundingClientRect(), averages.parentElement!.getBoundingClientRect()), 'the averages run out of their panel').toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
    const grades = document.querySelector('table.grades')!;
    expect.soft(overhang(grades.getBoundingClientRect(), grades.closest('.card')!.getBoundingClientRect()), 'the grades run out of their card').toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
    expectNoSidewaysScroll();
  });

  it.each(LANGS)('keeps the visitor header on the screen at 360 px (%s)', async (lang) => {
    await open({ path: '/', lang, width: PHONE_WIDTH, routes: VISITOR_ROUTES, signedIn: false });
    await expect.poll(() => all('.pub-head .end .btn.primary').length).toBe(1);
    await document.fonts.ready;

    const shown = all('.pub-head > .menu-button, .pub-head .end > a').filter((control) => control.checkVisibility());
    expect(shown.map((control) => control.className)).toEqual([expect.stringContaining('menu-button'), expect.stringContaining('sign-in')]);
    const name = document.querySelector('.pub-head .brand .name')!;
    for (const control of [...shown, name]) expectWhole(control, control);
    expect.soft(overlaps(textBox(name), shown[1]!.getBoundingClientRect()), 'OmniCourse runs under the buttons beside it').toBe(false);

    document.querySelector<HTMLButtonElement>('.pub-head .menu-button')!.click();
    await expect.poll(() => document.querySelector('#public-menu')!.checkVisibility({ visibilityProperty: true })).toBe(true);
    for (const row of all('#public-menu :is(a, .menu-row)')) expectWhole(row, row);
    expectNoSidewaysScroll();
  });

  it('fits the Explorer cohort label at phone width', async () => {
    await open({
      path: '/explorer', lang: 'en', width: PHONE_WIDTH,
      routes: {
        ...STUDENT_ROUTES, ...PLAN_CURRICULUM,
        'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }] },
        'GET /programs/APCS/curricula/2024/standing': { courses: [] },
      },
    });
    const cohort = page.getByRole('combobox', { name: 'Cohort', exact: true });
    await expect.element(cohort).toHaveTextContent('Cohort 2024');
    expectWhole(cohort.element().querySelector('.ui-select-value')!, cohort.element());
  });

  it.each(WIDTHS)('fits the calendar event title at %i px', async (width) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-12T03:00:00Z'));
    const other = event({ id: 'zz-other', kind: 'other', startsOn: '2026-11-12', title: 'Synthetic event' });
    await open({ path: '/calendar', lang: 'en', width, routes: { ...STUDENT_ROUTES, 'GET /academic-calendar': calendar([other]) } });
    const card = page.getByRole('button', { name: /^Other Synthetic event/ });
    await expect.element(card).toBeVisible();
    expectWhole(card.element().querySelector('.event-title')!, card.element());
  });

  it('fits the planner Add to term at desktop width', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-12T03:00:00Z'));
    await open({ path: `/plans/${PLAN_ID}`, lang: 'en', width: DESKTOP_WIDTH, routes: { ...STUDENT_ROUTES, ...PLAN_CURRICULUM } });
    const target = page.getByRole('combobox', { name: 'Add to', exact: true });
    await expect.element(target).toHaveTextContent('Term 1 2026–2027');
    expectWhole(target.element().querySelector('.ui-select-value')!, target.element());
  });

  it('keeps the group filter and the grade to retake readable on a phone planner', async () => {
    const attempts = degreeAudit({
      groups: [group(GRADUATION_GROUP_ID, 'Electives', { courses: [auditCourse('ZZ414', { status: 'failed', grade: 4 })] })],
    });
    await open({
      path: `/plans/${PLAN_ID}`, lang: 'en', width: PHONE_WIDTH,
      routes: { ...STUDENT_ROUTES, ...PLAN_CURRICULUM, ...PLAN_WITH_ELECTIVE, 'GET /users/me/audit': attempts },
    });
    const tile = '[data-test="tile-ZZ414"]';
    const taken = () => document.querySelector(`${tile} [data-state="retake"] .course-word`);
    const controls = () => document.querySelector(`${tile} .course-controls`);
    await expect.poll(() => taken()?.textContent).toBe('Retake 4.0');
    const card = document.querySelector(tile)!;
    expectWhole(taken()!, card);
    expectWhole(controls()!, card);
    expect(overlaps(textBox(taken()!), controls()!.getBoundingClientRect())).toBe(false);
  });

  it.each(LANGS)('keeps a refused planner save inside a 360 px screen (%s)', async (lang) => {
    await open({
      path: `/plans/${PLAN_ID}`, lang, width: PHONE_WIDTH,
      routes: {
        ...STUDENT_ROUTES, ...PLAN_CURRICULUM, ...PLAN_WITH_ELECTIVE,
        [`PUT /plans/${PLAN_ID}/placements`]: status(400, {
          statusCode: 400, code: 'validation_failed', message: ['placements.0.placements.0.requirementGroupId is not in this curriculum'],
        }),
      },
    });
    const remove = () => document.querySelector<HTMLButtonElement>('[data-test="tile-ZZ414"] [data-test="remove"]');
    await expect.poll(remove).not.toBeNull();
    remove()!.click();
    const error = page.getByRole('alert').filter({ hasText: 'requirementGroupId' });
    await expect.element(error).toBeVisible();
    expectWhole(error.element().querySelector(':scope > span')!, error.element());
    expectNoSidewaysScroll();
  });

  it('fits the program grant action in Vietnamese at phone width', async () => {
    await open({
      path: '/admin/access', lang: 'vi', width: PHONE_WIDTH,
      routes: {
        ...STUDENT_ROUTES, 'GET /admin/grants': ACCESS_MANAGER, 'GET /admin/access/programs': accessPrograms(),
        [`GET /admin/access/users/${OTHER_USER_ID}/grants`]: grants({ userId: OTHER_USER_ID }),
      },
    });
    const field = () => document.querySelector<HTMLInputElement>('#access-user-id');
    await expect.poll(field).not.toBeNull();
    await page.elementLocator(field()!).fill(OTHER_USER_ID);
    await userEvent.keyboard('{Enter}');
    const grant = page.getByRole('button', { name: 'Cấp quyền quản trị chương trình', exact: true });
    await expect.element(grant).toBeVisible();
    expectWhole(grant.element(), grant.element());
    expectNoSidewaysScroll();
  });

  it('fits the advisor sharing status at phone width', async () => {
    await open({ path: '/advisor', lang: 'en', width: PHONE_WIDTH, routes: { ...STUDENT_ROUTES, 'GET /advisor/consent': CONSENTED } });
    const chip = page.getByText(ADVISOR_MESSAGES.en.usingRecord, { exact: true });
    await expect.element(chip).toBeVisible();
    expectWhole(chip.element(), chip.element());
    expectNoSidewaysScroll();
  });

  it('wraps the advisor caution under the question box at 320 px', async () => {
    await open({ path: '/advisor', lang: 'en', width: NARROW_PHONE_WIDTH, routes: { ...STUDENT_ROUTES, 'GET /advisor/consent': CONSENTED } });
    const caution = page.getByText(ADVISOR_MESSAGES.en.caution, { exact: true });
    await expect.element(caution).toBeVisible();
    await document.fonts.ready;
    const hint = caution.element();
    expect.soft(overhang(textBox(hint), hint.getBoundingClientRect()), 'the caution fits its paragraph').toBeLessThanOrEqual(OVERFLOW_TOLERANCE_PX);
    expectNoSidewaysScroll();
  });

  it('fits the Vietnamese advisor conversation name on a phone', async () => {
    await open({ path: '/advisor', lang: 'vi', width: PHONE_WIDTH, routes: { ...STUDENT_ROUTES, 'GET /advisor/consent': CONSENTED } });
    await page.getByRole('textbox', { name: ADVISOR_MESSAGES.vi.questionLabel, exact: true }).fill('Câu hỏi thử');
    await page.getByRole('button', { name: ADVISOR_MESSAGES.vi.newConversation, exact: true }).click();
    await page.getByRole('button', { name: ADVISOR_MESSAGES.vi.conversations, exact: true }).click();
    const conversation = page.getByRole('button', { name: ADVISOR_MESSAGES.vi.conversationNumber(1), exact: true });
    await expect.element(conversation).toBeVisible();
    await document.fonts.ready;
    expectWhole(conversation.element().querySelector('span')!, conversation.element());
  });

  it('fits the Vietnamese Plan check heading on a phone', async () => {
    await open({ path: `/plans/${PLAN_ID}`, lang: 'vi', width: PHONE_WIDTH, routes: { ...STUDENT_ROUTES, ...PLAN_CURRICULUM } });
    const toggle = () => document.querySelector<HTMLButtonElement>('[data-test="issues-toggle"]');
    await expect.poll(toggle).not.toBeNull();
    toggle()!.click();
    const heading = page.getByRole('heading', { name: PLANNER_MESSAGES.vi.issuesTitle, exact: true });
    await expect.element(heading).toBeVisible();
    await document.fonts.ready;
    expectWhole(heading.element(), heading.element());
    expectNoSidewaysScroll();
  });

  it('fits a long Explorer program name beside the cohort at normal text spacing', async () => {
    spacing?.remove();
    const name = 'Synthetic Advanced Computer Science Program';
    await open({
      path: '/explorer', lang: 'en', width: PHONE_WIDTH,
      routes: {
        ...STUDENT_ROUTES, ...PLAN_CURRICULUM,
        'GET /programs': { programs: [{ ...CURRICULUM.program, nameEn: name, cohortYears: [2024], offeredCohortYears: [2024] }] },
        'GET /programs/APCS/curricula/2024/standing': { courses: [] },
      },
    });
    const program = page.getByRole('combobox', { name: 'Program', exact: true });
    await expect.element(program).toHaveTextContent(name);
    await document.fonts.ready;
    expectWhole(program.element().querySelector('.ui-select-value')!, program.element());
    expectNoSidewaysScroll();
  });

  it('keeps whole words together in a Calendar week event title on a phone', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-12T03:00:00Z'));
    const registration = event({ id: 'zz-week-registration', kind: 'registration', startsOn: '2026-11-12', title: 'Synthetic event' });
    await open({ path: '/calendar', lang: 'en', width: PHONE_WIDTH, routes: { ...STUDENT_ROUTES, 'GET /academic-calendar': calendar([registration]) } });
    const card = page.getByRole('button', { name: /^Course registration Synthetic event/ });
    await expect.element(card).toBeVisible();
    await document.fonts.ready;
    const label = card.element().querySelector('.event-title')!;
    expectWhole(label, card.element());
    const word = document.createRange();
    for (const { 0: value, index } of label.textContent!.matchAll(/\S+/g)) {
      word.setStart(label.firstChild!, index);
      word.setEnd(label.firstChild!, index + value.length);
      expect.soft(word.getClientRects().length, value).toBe(1);
    }
    expectNoSidewaysScroll();
  });

  it.each(LANGS)('keeps the requirement group actions on the screen at 360 px (%s)', async (lang) => {
    await open({ path: '/admin/curriculum', lang, width: PHONE_WIDTH, routes: PROGRAM_ADMIN_ROUTES });
    await expect.poll(() => document.querySelector('[data-test="open-import"]')).toBeTruthy();
    await document.fonts.ready;

    for (const action of ['add-group', 'open-import'].map((hook) => document.querySelector(`[data-test="${hook}"]`)!)) expectWhole(action, action);
    expectNoSidewaysScroll();
  });
});
