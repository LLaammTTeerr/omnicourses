import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import type { Program } from '../curriculum/api.js';
import { createMemoryHistory, type Router } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { SESSION_STORAGE_KEY } from '../auth/store.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { THEME_STORAGE_KEY } from '../shell/theme.js';
import { authResult } from '../auth/testing/fixtures.js';
import { nameOf, onTopAtItsCentre, shiftTabBackThrough, TEXT_FIELD_CARET_INSET, topReserve, withMinimumFontSize } from '../testing/focus-in-view.js';
import { CALENDAR_EVENT_KINDS } from '../calendar/api.js';
import { calendar, event } from '../calendar/testing/fixtures.js';
import { createAppRouter } from '../router.js';
import { hung, mockApi, status, lost } from '../testing/fetch.js';
import { describeElement, failingFirst, focused, pressEnterOn } from '../testing/focus.js';
import { outlineOf } from '../testing/forced-colours.js';
import { ADMIN_MESSAGES } from './messages.js';
import {
  ACCESS_MANAGER,
  accessPrograms,
  adminPrograms,
  BASE_GROUP,
  CATALOG_MAINTAINER,
  course,
  curriculum,
  CURRICULUM_ID,
  EVERY_GRANT,
  globalGrant,
  grants,
  group,
  GROUP_BASE_ID,
  NO_GRANTS,
  OTHER_USER_ID,
  PROGRAM_ID,
  programGrant,
  SHARED_COURSE,
} from './testing/fixtures.js';

const LONG = 'Nhómyêucầuthửcótênrấtdàikhôngcóchỗngắtdòngnàocảđểthửbềrộngcủabảng';
const LONG_NOTES = 'Sinh viên chọn tối thiểu 12 tín chỉ trong nhóm này, trong đó có ít nhất một học phần thực hành, theo ghi chú in dưới bảng của văn bản chính thức.';
const WIDE = curriculum([
  { ...BASE_GROUP, courses: [...BASE_GROUP.courses, course('ZZ20CHARACTERSCODE01', { nameVi: LONG, prerequisites: ['ZZ101', 'ZZ102', 'ZZ103'], offeringTerms: [1, 2, 3] })] },
  group('00000000-0000-4000-8000-000000000a07', LONG, { kind: 'elective', creditsTotalMin: 12, officialNotes: LONG_NOTES }),
]);
const PROGRAMS = { programs: [adminPrograms().programs[1]] };
const COHORT = `/admin/programs/${PROGRAM_ID}/cohorts/${CURRICULUM_ID}`;
const CALENDAR_EVENTS = CALENDAR_EVENT_KINDS.map((kind, index) =>
  event({ id: `zz-${kind}`, kind, startsOn: `2026-09-0${index + 1}`, title: `ZZ ${kind}` }),
);
const CALENDAR_ROUTES = {
  'GET /academic-calendar': calendar(CALENDAR_EVENTS),
  'GET /programs/ZZPROG/curricula/2025': status(404, { statusCode: 404, code: 'not_found', message: 'x' }),
  'GET /notifications/unread-count': { unread: 0 },
};
const PHONE_WIDTH = 360;
const VIEWPORT_HEIGHT = 780;
const UNDER_THE_BAR_PX = 4;
const TWO_PANES_FROM_PX = 1100;

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  close();
});

async function open(path: string, routes: Record<string, unknown> = {}): Promise<Router> {
  sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
  mockApi({
    'POST /auth/refresh': () => Response.json(authResult()),
    'GET /admin/grants': EVERY_GRANT,
    'GET /admin/programs': PROGRAMS,
    'GET /programs/ZZPROG/curricula/2024': WIDE,
    'GET /courses/ZZ101': SHARED_COURSE,
    'GET /admin/access/programs': accessPrograms(),
    [`GET /admin/access/users/${authResult().user.id}/grants`]: EVERY_GRANT,
    ...routes,
  });
  const router = createAppRouter(createMemoryHistory());
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  await router.push(path);
  await router.isReady();
  return router;
}

function close() {
  app?.unmount();
  host?.remove();
  app = host = undefined;
}

const q = (test: string) => document.querySelector<HTMLElement>(`[data-test="${test}"]`);

async function showCourses(): Promise<void> {
  await expect.poll(() => document.querySelector('[data-test="group-row"]')).not.toBeNull();
  const rows = () => document.querySelectorAll('[data-test="course-row"]').length;
  if (window.innerWidth < TWO_PANES_FROM_PX) document.querySelector<HTMLElement>('[data-test="group-open"]')!.click();
  await expect.poll(rows).toBe(4);
}

describe('the administration screens at a phone width and on a desktop', () => {
  it.each([400, 1280])('never scroll the page sideways at %i px, in either theme and either language', async (width) => {
    await page.viewport(width, 800);
    for (const [theme, lang] of [
      ['light', 'vi'],
      ['dark', 'en'],
    ] as const) {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      const fits = (what: string) => expect(document.documentElement.scrollWidth, `${what} at ${width} px (${theme}, ${lang})`).toBeLessThanOrEqual(window.innerWidth);

      await open('/admin/curriculum');
      await showCourses();
      expect(document.body.textContent).toContain(LONG);
      fits('the curriculum editor');
      if (width < TWO_PANES_FROM_PX) await userEvent.keyboard('{Escape}');
      document.querySelector<HTMLElement>(`[data-group-name="${LONG}"] [data-test="group-open"]`)!.click();
      await page.getByRole('button', { name: lang === 'vi' ? `Sửa nhóm ${LONG}` : `Edit the group ${LONG}` }).click();
      const dialog = page.getByRole('dialog', { name: lang === 'vi' ? `Sửa nhóm ${LONG}` : `Edit the group ${LONG}` });
      await expect.element(dialog).toBeVisible();
      await expect.poll(() => (dialog.element() as HTMLElement).getBoundingClientRect().right, { message: 'the drawer on screen' }).toBeLessThanOrEqual(window.innerWidth);
      expect((dialog.element() as HTMLElement).getBoundingClientRect().left, 'the drawer on screen').toBeGreaterThanOrEqual(0);
      expect((dialog.element() as HTMLElement).scrollWidth).toBeLessThanOrEqual((dialog.element() as HTMLElement).clientWidth);
      close();

      await open('/admin/catalog');
      await page.getByRole('textbox', { name: lang === 'vi' ? 'Mã học phần' : 'Course code' }).fill('ZZ101');
      await userEvent.keyboard('{Enter}');
      await expect.poll(() => document.querySelector('[data-test="catalog-course"]')?.getAttribute('data-course')).toBe('ZZ101');
      fits('the catalog');
      close();

      await open('/admin/access');
      await page.getByRole('textbox', { name: lang === 'vi' ? 'Mã người dùng' : 'User ID' }).fill(authResult().user.id);
      await userEvent.keyboard('{Enter}');
      await expect.poll(() => document.querySelector('[data-test="access-user"]')).not.toBeNull();
      fits('the access screen');
      close();
    }
  });

  it('lists Administration in the sidebar for a grant holder, and under More on a phone, never for a student', async () => {
    await page.viewport(1280, 800);
    await open('/admin');
    const link = page.getByRole('banner').getByRole('link', { name: 'Quản trị' });
    await expect.element(link).toBeVisible();
    await expect.poll(() => document.querySelector('[data-test="admin-tab-overview"]')?.getAttribute('aria-current')).toBe('page');
    await expect.element(link).toHaveAttribute('aria-current', 'page');
    close();

    await page.viewport(400, 800);
    await open('/admin/catalog');
    const more = page.getByRole('navigation', { name: 'Điều hướng nhanh' }).getByRole('button', { name: 'Thêm' });
    await expect.element(more).toHaveAttribute('aria-current', 'page');
    await more.click();
    await expect.element(page.getByRole('dialog').getByRole('link', { name: 'Quản trị' })).toBeVisible();
    close();

    await page.viewport(1280, 800);
    await open('/settings', { 'GET /admin/grants': NO_GRANTS, 'GET /auth/sessions': [], 'GET /programs': { programs: [] }, 'GET /users/me/onboarding': { program: null, cohort: null, targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null, finished: false } });
    await expect.element(page.getByRole('heading', { level: 1, name: 'Cài đặt' })).toBeVisible();
    await expect.element(page.getByRole('banner').getByRole('link', { name: new RegExp(authResult().user.displayName) })).toHaveAttribute('href', '/settings');
    await expect.element(page.getByRole('banner').getByRole('link', { name: 'Quản trị' })).not.toBeInTheDocument();
  });
});

describe('the administration section links', () => {
  const MIN_TOUCH_HEIGHT = 44;
  const PIXEL_TOLERANCE = 1;
  const DESKTOP_WIDTH = 1280;
  const allPaths = ['/admin/overview', '/admin/curriculum', '/admin/calendar', '/admin/catalog', '/admin/import', '/admin/access'];
  const cases = [
    { role: 'all sections', grants: EVERY_GRANT, paths: allPaths },
    { role: 'catalog maintainer', grants: CATALOG_MAINTAINER, paths: ['/admin/catalog', '/admin/import'] },
    { role: 'access manager', grants: ACCESS_MANAGER, paths: ['/admin/access'] },
  ];
  const sections = () => page.getByRole('navigation', { name: ADMIN_MESSAGES.vi.sections });

  it.each(cases)('uses the full phone width with equal touch targets for $role', async ({ grants, paths }) => {
    await page.viewport(PHONE_WIDTH, VIEWPORT_HEIGHT);
    await open(paths[0]!, { 'GET /admin/grants': grants, ...CALENDAR_ROUTES });
    const nav = sections();
    await expect.element(nav).toBeVisible();

    const element = nav.element() as HTMLElement;
    const frame = element.getBoundingClientRect();
    const container = element.parentElement!.getBoundingClientRect();
    const links = [...element.querySelectorAll('a')];
    const boxes = links.map((link) => link.getBoundingClientRect());
    const tabBar = document.querySelector('.tabbar')!.getBoundingClientRect();
    expect(links.map((link) => link.getAttribute('href'))).toEqual(paths);
    expect(links[0]!.getAttribute('aria-current')).toBe('page');

    expect.soft(Math.abs(frame.width - container.width)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect.soft(frame.bottom).toBeLessThanOrEqual(tabBar.top);
    expect.soft(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    for (const box of boxes) {
      expect.soft(box.height).toBeGreaterThanOrEqual(MIN_TOUCH_HEIGHT);
      expect.soft(Math.abs(box.width - boxes[0]!.width)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      expect.soft(box.left).toBeGreaterThanOrEqual(frame.left);
      expect.soft(box.right).toBeLessThanOrEqual(frame.right);
    }
    if (links.length === 1) {
      const { paddingLeft, paddingRight } = getComputedStyle(element);
      const contentWidth = element.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight);
      expect(Math.abs(boxes[0]!.width - contentWidth)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      return;
    }
    const next = links[1]!;
    next.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => next.getAttribute('aria-current')).toBe('page');
    expect(links[0]!.getAttribute('aria-current')).toBeNull();
  });

  it('keeps a compact row of section links on desktop', async () => {
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    await open('/admin/curriculum', CALENDAR_ROUTES);
    const nav = sections();
    await expect.element(nav).toBeVisible();

    const element = nav.element();
    const frame = element.getBoundingClientRect();
    const container = element.parentElement!.getBoundingClientRect();
    const title = document.querySelector('#admin-title')!.getBoundingClientRect();
    expect(frame.right).toBe(container.right);
    expect(frame.left).toBeGreaterThan(title.right);
    expect(frame.top).toBeLessThan(title.bottom);
    const links = [...element.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual(allPaths);
    expect(new Set(links.map((link) => link.getBoundingClientRect().top)).size).toBe(1);
  });

  it('shows the focus on the current section link as on any other', async () => {
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
    await open('/admin/curriculum', CALENDAR_ROUTES);
    const nav = sections();
    await expect.element(nav).toBeVisible();
    const current = nav.element().querySelector<HTMLElement>('[aria-current="page"]')!;
    const unfocused = outlineOf(current);
    current.focus();
    await userEvent.tab();
    const otherFocused = outlineOf(document.activeElement!);

    await userEvent.tab({ shift: true });

    expect(document.activeElement).toBe(current);
    expect(outlineOf(current)).toEqual(otherFocused);
    expect(outlineOf(current)).not.toEqual(unfocused);
  });
});

describe('the calendar event kind chips', () => {
  const DESKTOP_WIDTH = 1280;
  const SUBPIXEL_TOLERANCE = 0.5;

  it.each([
    [PHONE_WIDTH, 'vi'],
    [PHONE_WIDTH, 'en'],
    [DESKTOP_WIDTH, 'vi'],
    [DESKTOP_WIDTH, 'en'],
  ] as const)('stay inside their cells at %i px in %s', async (width, lang) => {
    await page.viewport(width, VIEWPORT_HEIGHT);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    await open('/admin/calendar', CALENDAR_ROUTES);
    expect(document.documentElement.lang).toBe(lang);
    const rows = () => document.querySelectorAll('[data-test="event-row"]');
    await expect.poll(() => rows().length).toBe(CALENDAR_EVENTS.length);
    await document.fonts.ready;
    for (const row of rows()) {
      const kind = row.querySelector<HTMLElement>('[data-test="event-kind"]')!;
      const cell = kind.getBoundingClientRect();
      const chip = kind.querySelector('.chip')!.getBoundingClientRect();
      const term = row.querySelector('[data-test="event-term"]')!.getBoundingClientRect();
      expect.soft(chip.left, kind.dataset.kind).toBeGreaterThanOrEqual(cell.left - SUBPIXEL_TOLERANCE);
      expect.soft(chip.right, kind.dataset.kind).toBeLessThanOrEqual(cell.right + SUBPIXEL_TOLERANCE);
      expect.soft(chip.right <= term.left || chip.left >= term.right || chip.bottom <= term.top || chip.top >= term.bottom, kind.dataset.kind).toBe(true);
    }
  });
});

describe('the groups table with long printed rules', () => {
  const RULE =
    'Sinh viên tích lũy tối thiểu 12 tín chỉ trong nhóm này. Trong đó có ít nhất một học phần thực hành và không quá hai học phần thuộc cùng một hướng chuyên ngành. ' +
    'Học phần đã tính cho nhóm khác không được tính lại. Sinh viên chọn hướng khóa luận phải hoàn thành cả hai học phần của hướng đó; nếu không, tín chỉ của học phần đầu không được tính. ' +
    'Ghi chú này chép nguyên văn từ văn bản chính thức, mục 7.3.';
  const NINE = curriculum(
    Array.from({ length: 9 }, (_unused, i) =>
      group(`00000000-0000-4000-8000-0000000009a${i}`, `Nhóm kiến thức thử số ${i + 1} của chương trình`, { kind: i % 2 ? 'elective' : 'compulsory', creditsTotalMin: i % 2 ? 12 : null, creditsTotal: i % 2 ? null : 24, officialNotes: RULE, courses: i === 0 ? BASE_GROUP.courses : [] }),
    ),
  );
  const height = (el: Element | null | undefined) => el!.getBoundingClientRect().height;

  it.each([
    [400, 'vi', 130],
    [400, 'en', 130],
    [1280, 'vi', 130],
    [1280, 'en', 130],
  ] as const)('keeps a row compact at %i px in %s, with its actions on screen and the whole rule one key press away once the group is open', async (width, lang, tallest) => {
    await page.viewport(width, 844);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    await open('/admin/curriculum', { 'GET /programs/ZZPROG/curricula/2024': NINE });
    expect(document.documentElement.lang).toBe(lang);
    await expect.poll(() => document.querySelectorAll('[data-test="group-row"]').length).toBe(9);
    const rows = [...document.querySelectorAll('[data-test="group-row"]')];
    for (const [i, row] of rows.entries()) {
      expect(height(row), `group ${i + 1} at ${width} px (${lang})`).toBeLessThanOrEqual(tallest);
      for (const button of row.querySelectorAll('button')) {
        const box = button.getBoundingClientRect();
        expect(box.left, button.textContent ?? '').toBeGreaterThanOrEqual(0);
        expect(box.right, button.textContent ?? '').toBeLessThanOrEqual(window.innerWidth);
      }
    }
    const wrap = document.querySelector('.admin-groups')!.parentElement!;
    expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);

    rows[0]!.querySelector<HTMLElement>('[data-test="group-open"]')!.click();
    await expect.poll(() => q('group-note')).not.toBeNull();
    const note = q('group-note')!;
    const toggle = q('group-note-toggle')!;
    expect(note.textContent).toBe(RULE);
    expect(note.scrollHeight).toBeGreaterThan(note.clientHeight);
    const before = height(note);
    toggle.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('true');
    expect(height(note)).toBeGreaterThan(before);
    expect(note.scrollHeight).toBeLessThanOrEqual(note.clientHeight + 1);
    expect(document.activeElement).toBe(toggle);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => toggle.getAttribute('aria-expanded')).toBe('false');
    expect(height(note)).toBeCloseTo(before, 1);
  });

  it('edits the rules of a course only in its drawer, and shows every sort mark whole', async () => {
    await page.viewport(1280, 900);
    await open('/admin/curriculum');
    await showCourses();
    for (const row of document.querySelectorAll('[data-test="course-row"]')) expect(row.querySelector('[data-test^="edit-"]')).toBeNull();
    for (const mark of document.querySelectorAll('.sort-mark')) {
      const heading = mark.closest('th')!.getBoundingClientRect();
      const { left, right } = mark.getBoundingClientRect();
      expect(left).toBeGreaterThanOrEqual(heading.left);
      expect(right).toBeLessThanOrEqual(heading.right);
    }
    document.querySelector<HTMLElement>('[data-test="course-open"]')!.click();
    await expect.poll(() => document.querySelectorAll('dialog[open] [data-test^="edit-"]').length).toBe(3);
  });

  it.each([400, 1280])('keeps Save of the school date form on screen from the start at %i px', async (width) => {
    await page.viewport(width, 720);
    await open('/admin/calendar', CALENDAR_ROUTES);
    await expect.poll(() => q('add-event')).not.toBeNull();
    q('add-event')!.click();
    const save = () => document.querySelector('dialog[open] button[type="submit"]');
    await expect.poll(save).not.toBeNull();
    await expect.poll(() => Math.round(save()!.getBoundingClientRect().bottom)).toBeLessThanOrEqual(720);
    expect(save()!.getBoundingClientRect().top).toBeGreaterThan(0);
  });

  it('shows each course of the open group as a card on a phone, with its rules named and their controls on screen', async () => {
    await page.viewport(400, 844);
    await open('/admin/curriculum');
    await showCourses();
    for (const row of document.querySelectorAll('[data-test="course-row"]')) {
      for (const button of row.querySelectorAll('button')) {
        const box = button.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(window.innerWidth);
      }
      expect(getComputedStyle(row.querySelector('[data-test="prerequisites"]')!, '::before').content).toBe('"Tiên quyết"');
    }
    const wrap = document.querySelector('.admin-courses')!.parentElement!;
    expect(wrap.scrollWidth).toBeLessThanOrEqual(wrap.clientWidth);
  });
});

describe('the program list of the access screen on a phone', () => {
  it('shows a long program name whole, inside the screen', async () => {
    const long = 'Cử nhân ngành Khoa học máy tính thử nghiệm - Chương trình Tiên tiến có tên rất dài';
    await page.viewport(400, 844);
    await open('/admin/access', { 'GET /admin/access/programs': { programs: [{ id: PROGRAM_ID, code: 'ZZPROG', nameVi: long }, ...accessPrograms().programs.slice(0, 1)] } });
    await page.getByRole('textbox', { name: 'Mã người dùng' }).fill(authResult().user.id);
    await userEvent.keyboard('{Enter}');
    const select = page.getByRole('combobox', { name: 'Chương trình' });
    await expect.element(select).toBeVisible();
    await select.click();
    const list = page.getByRole('listbox');
    await expect.element(list).toBeVisible();
    const box = (list.element() as HTMLElement).getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(window.innerWidth);
    for (const option of (list.element() as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]')) {
      expect(option.getBoundingClientRect().right, option.textContent ?? '').toBeLessThanOrEqual(window.innerWidth);
      expect(option.scrollWidth, option.textContent ?? '').toBeLessThanOrEqual(option.clientWidth);
    }
    expect((list.element() as HTMLElement).textContent).toContain(long);
    expect((list.element() as HTMLElement).scrollWidth).toBeLessThanOrEqual((list.element() as HTMLElement).clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  });
});

describe('the administration dialogs with the keyboard', () => {
  it('opens a form from the keyboard, keeps the focus inside it, and gives the focus back on Escape, sending nothing', async () => {
    await page.viewport(1280, 800);
    await open('/admin/curriculum');
    const add = page.getByRole('button', { name: 'Thêm nhóm' });
    await expect.element(add).toBeVisible();
    (add.element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    const dialog = page.getByRole('dialog', { name: 'Nhóm yêu cầu mới' });
    await expect.element(dialog).toBeVisible();
    await expect.element(page.getByRole('textbox', { name: 'Tên nhóm' })).toHaveFocus();
    await userEvent.keyboard('Nhóm thử từ bàn phím');
    const TABS_PAST_THE_LAST_BUTTON = 8;
    for (let i = 0; i < TABS_PAST_THE_LAST_BUTTON; i++) await userEvent.keyboard('{Tab}');
    expect((dialog.element() as HTMLElement).contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(add).toHaveFocus();
    expect(vi.mocked(fetch).mock.calls.filter(([url, init]) => String(url).includes('/admin/') && (init?.method ?? 'GET') !== 'GET')).toEqual([]);
  });

  it('links a course from the keyboard alone, and keeps the focus on the code box for the next one', async () => {
    let saved = WIDE;
    await page.viewport(1280, 800);
    await open('/admin/curriculum', {
      'GET /programs/ZZPROG/curricula/2024': () => Response.json(saved),
      [`PUT ${COHORT}/requirement-groups/${GROUP_BASE_ID}/courses/zz777`]: () => {
        saved = curriculum([{ ...WIDE.requirementGroups[0]!, courses: [...WIDE.requirementGroups[0]!.courses, course('ZZ777')] }, WIDE.requirementGroups[1]!]);
        return new Response(null, { status: 204 });
      },
    });
    const box = page.getByRole('textbox', { name: 'Mã học phần' });
    await expect.element(box).toBeVisible();
    await box.fill('zz777');
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.querySelector('[data-test="course-row"][data-course="ZZ777"]')).not.toBeNull();
    await expect.element(box).toHaveFocus();
    await expect.element(box).toHaveValue('');
    await expect.element(page.getByRole('status').filter({ hasText: 'Đã thêm ZZ777 vào nhóm Kiến thức cơ sở thử.' })).toBeInTheDocument();
  });

  it('tells "not recorded" from "none" in words a screen reader hears, not by colour', async () => {
    await page.viewport(1280, 800);
    await open('/admin/curriculum');
    await expect.poll(() => document.querySelectorAll('[data-test="course-row"]').length).toBe(4);
    const row = (code: string) => page.getByRole('row', { name: new RegExp(`\\b${code}\\b`) });
    await expect.element(row('ZZ101').getByText('Không có').first()).toBeVisible();
    await expect.element(row('ZZ103').getByText('Chưa ghi nhận').first()).toBeVisible();
  });
});

describe('the CSV import screen and the program and cohort dialogs (UC-11 A1, A2, A9)', () => {
  const HEADER = 'code,name_vi,name_en,credits,theory_periods,lab_periods,exercise_periods,project_periods';
  const CSV = `${HEADER}\nZZ300,${LONG},,4,45,30,,\nZZ101,Học phần thử ZZ101,,3,45,30,,0\n`;
  const plain = { nameEn: null, theoryPeriods: 45, labPeriods: 30, exercisePeriods: null, projectPeriods: null };
  const AFFECTED = { curriculumId: CURRICULUM_ID, curriculumCode: 'ZZPROG2024', programCode: 'ZZPROG', cohortYear: 2024 };
  const PREVIEW = {
    fileType: 'catalog_courses',
    errors: [{ record: 4, field: 'credits', message: `credits must be an integer number; ${LONG}` }],
    summary: { inserts: 1, updates: 1, noOps: 0 },
    reviewVersion: null,
    rows: [
      { record: 2, action: 'insert', code: 'ZZ300', nameVi: LONG, credits: 4, ...plain, changedFields: [], current: null, affectedCurricula: [] },
      { record: 3, action: 'update', code: 'ZZ101', nameVi: 'Học phần thử ZZ101', credits: 3, ...plain, projectPeriods: 0, changedFields: ['credits', 'projectPeriods'], current: { code: 'ZZ101', nameVi: 'Học phần thử ZZ101', credits: 4, ...plain }, affectedCurricula: [AFFECTED] },
      { record: 5, action: 'no_op', code: 'ZZ20CHARACTERSCODE01', nameVi: 'Học phần thử', credits: 3, ...plain, changedFields: [], current: null, affectedCurricula: [] },
    ],
    affectedCurricula: [AFFECTED],
  };
  const PROGRAM = { code: 'ZZPROG', nameVi: 'Chương trình thử', nameEn: null, faculty: 'Khoa thử', trainingType: null, cohortYears: [2024], offeredCohortYears: [2024] } satisfies Program;
  const COHORT_DETAILS = { id: CURRICULUM_ID, programId: PROGRAM_ID, cohortYear: 2024, code: 'ZZPROG2024', nameVi: 'CTĐT thử khóa 2024', nameEn: null, language: 'vi', totalCreditsMin: null, offered: true, updatedAt: '2026-11-25T02:00:00.000Z' };
  const routes = { 'POST /admin/catalog/imports/preview': PREVIEW, 'GET /programs': { programs: [PROGRAM] }, [`GET ${COHORT}`]: COHORT_DETAILS };

  async function previewCsv() {
    const input = page.getByLabelText(/^(Thả tệp CSV|Drop a CSV file)/);
    await userEvent.upload(input, new File([CSV], 'zz-thu.csv', { type: 'text/csv' }));
    await expect.poll(() => (q('import-preview') as HTMLButtonElement | null)?.disabled).toBe(false);
    q('import-preview')!.click();
    await expect.poll(() => document.querySelectorAll('[data-test="import-row"]').length).toBe(3);
  }
  function inside(what: string, element: HTMLElement) {
    const box = element.getBoundingClientRect();
    expect(box.left, what).toBeGreaterThanOrEqual(0);
    expect(box.right, what).toBeLessThanOrEqual(window.innerWidth);
  }

  it.each([360, 1280])('fit inside the screen at %i px, in Vietnamese and in English', async (width) => {
    await page.viewport(width, 800);
    for (const lang of ['vi', 'en'] as const) {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      const fits = (what: string) => expect(document.documentElement.scrollWidth, `${what} at ${width} px (${lang})`).toBeLessThanOrEqual(window.innerWidth);

      await open('/admin/import?type=catalog_courses', routes);
      await expect.element(page.getByRole('heading', { name: lang === 'vi' ? 'Nhập từ tệp CSV' : 'Import from a CSV file' })).toBeVisible();
      fits('the import screen');
      await previewCsv();
      expect(q('import-errors')!.textContent).toContain(lang === 'vi' ? 'Bản ghi 4' : 'Record 4');
      expect(q('import-result')!.textContent).toContain(LONG);
      fits('the import preview');
      for (const test of ['import-errors', 'import-result', 'import-affected']) inside(test, q(test)!);
      for (const wrap of document.querySelectorAll<HTMLElement>('.table-wrap')) inside('a table box', wrap);
      for (const row of document.querySelectorAll<HTMLElement>('[data-test="import-row"]')) {
        const [action, code] = [row.querySelector('.chip')!.getBoundingClientRect(), row.querySelector('.code')!.getBoundingClientRect()];
        expect(action.right <= code.left || action.bottom <= code.top, `the action of record ${row.dataset.record} clear of its code`).toBe(true);
        expect(action.right, `the action of record ${row.dataset.record} inside its cell`).toBeLessThanOrEqual(row.querySelector('.chip')!.parentElement!.getBoundingClientRect().right + 0.5);
      }
      const [cancelBox, confirmBox] = [q('import-cancel')!.getBoundingClientRect(), q('import-confirm')!.getBoundingClientRect()];
      expect(cancelBox.right < confirmBox.left || cancelBox.bottom < confirmBox.top, 'a gap between Cancel and Confirm').toBe(true);
      close();

      await open('/admin/curriculum', routes);
      await expect.poll(() => q('program-edit')).not.toBeNull();
      for (const button of ['program-edit', 'cohort-edit', 'cohort-add']) {
        await expect.poll(() => (q(button) as HTMLButtonElement | null)?.disabled).toBe(false);
        q(button)!.click();
        const dialog = page.getByRole('dialog');
        await expect.element(dialog).toBeVisible();
        const element = dialog.element() as HTMLElement;
        await expect.poll(() => element.getBoundingClientRect().right, { message: button }).toBeLessThanOrEqual(window.innerWidth);
        inside(button, element);
        expect(element.scrollWidth, button).toBeLessThanOrEqual(element.clientWidth);
        await userEvent.keyboard('{Escape}');
        await expect.element(dialog).not.toBeInTheDocument();
      }
      fits('the curriculum banner');
      close();

      await open('/admin/access', routes);
      await expect.poll(() => q('program-add')).not.toBeNull();
      q('program-add')!.click();
      const dialog = page.getByRole('dialog');
      await expect.element(dialog).toBeVisible();
      await expect.poll(() => (dialog.element() as HTMLElement).getBoundingClientRect().right, { message: 'the new program drawer' }).toBeLessThanOrEqual(window.innerWidth);
      inside('the new program dialog', dialog.element() as HTMLElement);
      fits('the access screen with the new program dialog');
      close();
    }
  });

  it('fits the group-links preview and the program and cohort pickers inside the screen at 360 px', async () => {
    await page.viewport(360, 800);
    const LINKS = `/admin/programs/${PROGRAM_ID}/cohorts/${CURRICULUM_ID}/imports`;
    const LINK_PREVIEW = {
      fileType: 'group_links',
      programId: PROGRAM_ID,
      curriculumId: CURRICULUM_ID,
      errors: [],
      summary: { inserts: 1, updates: 0, noOps: 1 },
      reviewVersion: 'zz-review-links',
      rows: [
        { record: 2, action: 'insert', requirementGroupName: LONG, requirementGroupId: GROUP_BASE_ID, courseCode: 'ZZ20CHARACTERSCODE01' },
        { record: 3, action: 'no_op', requirementGroupName: LONG, requirementGroupId: GROUP_BASE_ID, courseCode: 'ZZ101' },
      ],
    };
    for (const lang of ['vi', 'en'] as const) {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
      const fits = (what: string) => expect(document.documentElement.scrollWidth, `${what} (${lang})`).toBeLessThanOrEqual(window.innerWidth);
      await open(`/admin/import?type=group_links&program=${PROGRAM_ID}&cohort=${CURRICULUM_ID}`, { ...routes, [`POST ${LINKS}/preview`]: LINK_PREVIEW });
      expect(document.documentElement.lang).toBe(lang);
      await expect.poll(() => q('import-cohort')).not.toBeNull();
      for (const picker of ['import-program', 'import-cohort']) inside(picker, q(picker)!);
      fits('the pickers');
      const input = page.getByLabelText(/^(Thả tệp CSV|Drop a CSV file)/);
      await userEvent.upload(input, new File([`requirement_group_name,course_code\n${LONG},ZZ20CHARACTERSCODE01\n${LONG},ZZ101\n`], 'zz-thu.csv', { type: 'text/csv' }));
      await expect.poll(() => (q('import-preview') as HTMLButtonElement | null)?.disabled).toBe(false);
      q('import-preview')!.click();
      await expect.poll(() => document.querySelectorAll('[data-test="import-row"]').length).toBe(2);
      expect(q('import-result')!.textContent).toContain(LONG);
      fits('the group-links preview');
      inside('the preview', q('import-result')!);
      for (const wrap of document.querySelectorAll<HTMLElement>('.table-wrap')) inside('a table box', wrap);
      for (const row of document.querySelectorAll<HTMLElement>('[data-test="import-row"]')) {
        for (const cell of row.querySelectorAll<HTMLElement>('th, td')) inside(`a cell of record ${row.dataset.record}`, cell);
        const [action, code] = [row.querySelector('.chip')!.getBoundingClientRect(), row.querySelector('.code')!.getBoundingClientRect()];
        expect(action.right <= code.left || action.bottom <= code.top, `the action of record ${row.dataset.record} clear of its course`).toBe(true);
      }
      for (const picker of ['import-program', 'import-cohort']) inside(picker, q(picker)!);
      close();
    }
  });

  it('confirms a previewed file from the keyboard, once', async () => {
    await page.viewport(1280, 800);
    await open('/admin/import?type=catalog_courses', {
      ...routes,
      'POST /admin/catalog/imports/preview': { ...PREVIEW, errors: [], reviewVersion: 'zz-review-1' },
      'POST /admin/catalog/imports/confirm': { fileType: 'catalog_courses', summary: { inserts: 1, updates: 1, noOps: 0 } },
    });
    await previewCsv();
    const confirm = page.getByRole('button', { name: 'Lưu tệp' });
    await expect.element(confirm).toBeEnabled();
    (confirm.element() as HTMLElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => q('import-result')).toBeNull();
    const confirms = vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/confirm'));
    expect(confirms.map(([, init]) => JSON.parse(String(init?.body)).reviewVersion)).toEqual(['zz-review-1']);
    await expect.element(page.getByLabelText(/^Thả tệp CSV/)).toHaveFocus();
  });

  it('moves focus from Try again on a lost preview to the import heading', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let previews = 0;
    await open('/admin/import?type=catalog_courses', {
      ...routes,
      'POST /admin/catalog/imports/preview': (init: RequestInit | undefined) => (previews++ ? hung(init) : lost()),
    });
    const input = page.getByLabelText(/^(Thả tệp CSV|Drop a CSV file)/);
    await userEvent.upload(input, new File([CSV], 'zz-thu.csv', { type: 'text/csv' }));
    await expect.poll(() => (q('import-preview') as HTMLButtonElement | null)?.disabled).toBe(false);
    q('import-preview')!.click();
    await expect.poll(() => q('import-preview-failed')).not.toBeNull();
    const retry = q('import-preview-failed')!.querySelector('button')!;
    await pressEnterOn(retry);
    await expect.poll(() => retry.isConnected).toBe(false);
    await expect.poll(focused).toBe('import-admin-title');
  });

  it('moves focus from Reload under a lost confirmation to the problem it rewrote, once the reload button goes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let offline = false;
    const ready = { ...PREVIEW, errors: [], reviewVersion: 'zz-review-1' };
    await open('/admin/import?type=catalog_courses', {
      ...routes,
      'POST /admin/catalog/imports/preview': () => (offline ? lost() : Response.json(ready)),
      'POST /admin/catalog/imports/confirm': () => {
        offline = true;
        return lost();
      },
    });
    await previewCsv();
    q('import-confirm')!.click();
    await expect.poll(() => document.querySelector('[data-test="admin-reload"]')).not.toBeNull();
    offline = false;
    const reload = document.querySelector('[data-test="admin-reload"]')!;
    await pressEnterOn(reload);
    await expect.poll(() => reload.isConnected).toBe(false);
    await expect.poll(focused).toBe('admin-problem');
  });

  it('chooses a file, previews it and cancels from the keyboard, sending no confirmation', async () => {
    await page.viewport(1280, 800);
    await open('/admin/import?type=catalog_courses', { ...routes, 'POST /admin/catalog/imports/preview': { ...PREVIEW, errors: [], reviewVersion: 'zz-review-1' } });
    const input = page.getByLabelText(/^Thả tệp CSV/);
    await userEvent.upload(input, new File([CSV], 'zz-thu.csv', { type: 'text/csv' }));
    await expect.poll(() => (q('import-preview') as HTMLButtonElement | null)?.disabled).toBe(false);
    (input.element() as HTMLElement).focus();
    await userEvent.keyboard('{Tab}{Tab}');
    await expect.element(page.getByRole('button', { name: 'Xem trước' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.querySelectorAll('[data-test="import-row"]').length).toBe(3);
    q('import-cancel')!.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => q('import-result')).toBeNull();
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/confirm'))).toEqual([]);
  });
});

const REFLOW_WIDTH = 320;
const PHONE_FOCUS_WALKS = [
  ['/admin/calendar', '[data-test="event-delete"]', CALENDAR_EVENTS.length],
  ['/admin/import?type=catalog_courses', '[data-test="import-file"]', 1],
  ['/admin/import?type=group_links', '[data-test="import-cohort"]', 1],
] as const;

async function openAtPhoneWidthInVietnamese(path: string, selector: string, count: number): Promise<HTMLElement> {
  await page.viewport(PHONE_WIDTH, VIEWPORT_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, 'vi');
  await open(path, CALENDAR_ROUTES);
  await expect.poll(() => document.querySelectorAll(selector).length).toBe(count);
  await document.fonts.ready;
  return document.querySelector('main')!;
}

describe('keyboard focus below the phone top bar', () => {
  it.each(PHONE_FOCUS_WALKS)('keeps controls visible while shift-tabbing back through %s', async (path, selector, count) => {
    const main = await openAtPhoneWidthInVietnamese(path, selector, count);
    window.scrollTo(0, document.documentElement.scrollHeight);
    document.querySelector<HTMLElement>('.tabbar a')!.focus();
    const visited = await shiftTabBackThrough(main, document.querySelector('.mobile-top')!);
    expect([...main.querySelectorAll(selector)].filter((target) => !visited.has(target)).map(nameOf), 'Shift+Tab passes every target').toEqual([]);
  });

  it.each([
    [REFLOW_WIDTH, 'en'],
    [REFLOW_WIDTH, 'vi'],
    [PHONE_WIDTH, 'en'],
    [PHONE_WIDTH, 'vi'],
  ] as const)('reserves the height of the top bar and a text field caret inset when the page scrolls to a control, at %i px in %s', async (width, lang) => {
    await page.viewport(width, VIEWPORT_HEIGHT);
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    await open('/admin/calendar', CALENDAR_ROUTES);
    await expect.poll(() => document.querySelectorAll('[data-test="event-delete"]').length).toBe(CALENDAR_EVENTS.length);
    await document.fonts.ready;
    expect(document.documentElement.lang).toBe(lang);

    const bar = document.querySelector('.mobile-top')!;
    await expect.poll(() => topReserve() - bar.getBoundingClientRect().height).toBeGreaterThanOrEqual(TEXT_FIELD_CARET_INSET);
  });

  it('keeps the reserve below a top bar that a minimum font size makes taller', async () => {
    await openAtPhoneWidthInVietnamese('/admin/calendar', '[data-test="event-delete"]', CALENDAR_EVENTS.length);
    const bar = document.querySelector('.mobile-top')!;
    const usual = bar.getBoundingClientRect().height;

    withMinimumFontSize('.mobile-top');
    await expect.poll(() => bar.getBoundingClientRect().height, { message: 'the bar grows' }).toBeGreaterThan(usual);
    await expect.poll(() => topReserve() - bar.getBoundingClientRect().height, { message: 'the reserve below the taller bar' }).toBeGreaterThanOrEqual(TEXT_FIELD_CARET_INSET);
  });
});

describe('keyboard focus above the phone tab bar', () => {
  it.each(PHONE_FOCUS_WALKS)('keeps controls visible while tabbing through %s', async (path, selector, count) => {
    const main = await openAtPhoneWidthInVietnamese(path, selector, count);
    const last = [...main.querySelectorAll(selector)].at(-1)!;
    const tabbar = document.querySelector('.tabbar')!;
    const visited = new Set<Element>();
    main.focus();
    do {
      await userEvent.tab();
      const focused = document.activeElement!;
      expect(main.contains(focused) && !visited.has(focused), 'Tab reaches the target in the main content').toBe(true);
      visited.add(focused);
      const label = nameOf(focused);
      expect.soft(focused.getBoundingClientRect().bottom, label).toBeLessThanOrEqual(tabbar.getBoundingClientRect().top);
      expect.soft(onTopAtItsCentre(focused), label).toBe(true);
    } while (document.activeElement !== last);
  });

  it('lifts a control whose lower edge is under the bar when Tab reaches it', async () => {
    await openAtPhoneWidthInVietnamese('/admin/calendar', '[data-test="event-delete"]', CALENDAR_EVENTS.length);
    const from = document.querySelectorAll<HTMLElement>('[data-test="event-delete"]')[2]!;
    const target = document.querySelectorAll<HTMLElement>('[data-test="event-edit"]')[3]!;
    const bar = document.querySelector('.tabbar')!.getBoundingClientRect();
    from.focus({ preventScroll: true });
    window.scrollBy(0, target.getBoundingClientRect().bottom - bar.top - UNDER_THE_BAR_PX);
    expect(target.getBoundingClientRect().bottom, 'the bar covers the lower edge before Tab').toBeGreaterThan(bar.top);

    await userEvent.tab();
    expect(document.activeElement).toBe(target);
    expect(target.getBoundingClientRect().bottom).toBeLessThanOrEqual(bar.top);
  });
});

describe('where focus goes when a Try again or Reload button of administration removes itself (APG dialog pattern, note 2)', () => {
  const OTHER_GRANTS = `GET /admin/access/users/${OTHER_USER_ID}/grants`;

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  async function lookUp(box: string, value: string): Promise<void> {
    await expect.poll(() => document.querySelector(box)).not.toBeNull();
    await userEvent.fill(document.querySelector(box)!, value);
    await userEvent.keyboard('{Enter}');
  }

  async function pressAndExpectFocusOn(button: string, target: string): Promise<void> {
    await expect.poll(() => document.querySelector(button)).not.toBeNull();
    const pressed = document.querySelector(button)!;
    await pressEnterOn(pressed);
    await expect.poll(() => pressed.isConnected).toBe(false);
    const expected = document.querySelector(target);
    await expect.poll(focused).toBe(describeElement(expected));
    expect(document.activeElement).toBe(expected);
  }

  async function confirmThenCancel(row: string, action: string): Promise<void> {
    await expect.poll(() => document.querySelector(`${row} ${action}`)).not.toBeNull();
    (document.querySelector<HTMLButtonElement>(`${row} ${action}`)!).click();
    await expect.poll(() => document.querySelector('dialog[open] [data-test="confirm-yes"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('dialog[open] [data-test="confirm-yes"]')!.click();
    await expect.poll(() => document.querySelector('dialog[open] [data-test="admin-problem"]')?.getAttribute('data-code')).toBe('unknown');
    document.querySelector<HTMLButtonElement>('dialog[open] [data-test="confirm-no"]')!.click();
  }

  it.each([
    { what: 'the programs of the calendar', path: '/admin/calendar', failing: 'GET /admin/programs', retry: '[data-test="programs-failed"] button', target: '#calendar-admin-title' },
    { what: 'a calendar', path: '/admin/calendar', failing: 'GET /academic-calendar', retry: '[data-test="calendar-failed"] button', target: '#calendar-admin-title' },
    { what: 'the programs of the curriculum', path: '/admin/curriculum', failing: 'GET /admin/programs', retry: '[data-test="programs-failed"] button', target: '#curriculum-admin-title' },
    { what: 'a curriculum', path: '/admin/curriculum', failing: 'GET /programs/ZZPROG/curricula/2024', retry: '[data-test="curriculum-failed"] button', target: '#curriculum-admin-title' },
    { what: 'the programs of an import', path: '/admin/import?type=group_links', failing: 'GET /admin/programs', retry: '[data-test="import-programs-failed"] button', target: '#import-admin-title' },
    { what: 'your own grants', path: '/admin/calendar', failing: 'GET /admin/grants', retry: '[data-test="admin-grants-failed"] button', target: '#admin-title', failures: Number.POSITIVE_INFINITY },
  ])('moves focus from Try again on $what to $target', async ({ path, failing, retry, target, failures = 2 }) => {
    await open(path, { ...CALENDAR_ROUTES, [failing]: failingFirst(failures) });
    await pressAndExpectFocusOn(retry, target);
  });

  it('moves focus from Try again on a catalog course to the catalog heading', async () => {
    await open('/admin/catalog', { 'GET /courses/ZZ200': failingFirst() });
    await lookUp('#catalog-code', 'ZZ200');
    await pressAndExpectFocusOn('[data-test="catalog-failed"] button', '#catalog-admin-title');
  });

  it("moves focus from Try again on a user's grants to the access heading", async () => {
    await open('/admin/access', { [OTHER_GRANTS]: failingFirst() });
    await lookUp('#access-user-id', OTHER_USER_ID);
    await pressAndExpectFocusOn('[data-test="access-failed"] button', '#access-admin-title');
  });

  it('moves focus from Try again on the programs to grant to their heading', async () => {
    await open('/admin/access', { [OTHER_GRANTS]: grants({ userId: OTHER_USER_ID }), 'GET /admin/access/programs': failingFirst(2) });
    await lookUp('#access-user-id', OTHER_USER_ID);
    await pressAndExpectFocusOn('[data-test="access-programs-failed"] button', '#access-programs-title');
  });

  it('moves focus from Reload on a stale calendar to the calendar heading', async () => {
    let offline = false;
    const events = CALENDAR_EVENTS.slice(0, 2);
    await open('/admin/calendar', {
      'GET /academic-calendar': () => (offline ? lost() : Response.json(calendar(events))),
      [`DELETE /admin/programs/${PROGRAM_ID}/calendar-events/${events[0]!.id}`]: () => {
        offline = true;
        return status(204)();
      },
    });
    await expect.poll(() => document.querySelector(`[data-event-id="${events[0]!.id}"] [data-test="event-delete"]`)).not.toBeNull();
    document.querySelector<HTMLButtonElement>(`[data-event-id="${events[0]!.id}"] [data-test="event-delete"]`)!.click();
    await expect.poll(() => document.querySelector('dialog[open] [data-test="confirm-yes"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('dialog[open] [data-test="confirm-yes"]')!.click();
    await expect.poll(() => document.querySelector('[data-test="calendar-stale"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('[data-test="calendar-reload"]', '#calendar-admin-title');
  });

  it('moves focus from Reload on a stale curriculum to the curriculum heading', async () => {
    await page.viewport(1280, 800);
    let offline = false;
    await open('/admin/curriculum', {
      'GET /programs/ZZPROG/curricula/2024': () => (offline ? lost() : Response.json(curriculum([{ ...BASE_GROUP, courses: [] }]))),
      [`DELETE ${COHORT}/requirement-groups/${GROUP_BASE_ID}`]: () => {
        offline = true;
        return status(204)();
      },
    });
    await confirmDeletingFirstGroup();
    await expect.poll(() => document.querySelector('[data-test="curriculum-stale"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('[data-test="curriculum-reload"]', '#curriculum-admin-title');
  });

  async function confirmDeletingFirstGroup(): Promise<void> {
    await expect.poll(() => document.querySelector('[data-test="group-delete"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-test="group-delete"]')!.click();
    await expect.poll(() => document.querySelector('dialog[open] [data-test="confirm-yes"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('dialog[open] [data-test="confirm-yes"]')!.click();
  }

  it('moves focus from Reload on a stale catalog course to the catalog heading', async () => {
    let offline = false;
    await open('/admin/catalog', {
      'GET /courses/ZZ101': () => (offline ? lost() : Response.json({ ...SHARED_COURSE, memberships: [] })),
      'DELETE /admin/catalog/courses/ZZ101': () => {
        offline = true;
        return lost();
      },
    });
    await lookUp('#catalog-code', 'ZZ101');
    await confirmThenCancel('[data-test="catalog-course"]', '[data-test="catalog-delete"]');
    await expect.poll(() => document.querySelector('[data-test="catalog-stale"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('[data-test="catalog-reload"]', '#catalog-admin-title');
  });

  it("moves focus from Reload on a user's stale grants to the access heading", async () => {
    let offline = false;
    await open('/admin/access', {
      [OTHER_GRANTS]: () => (offline ? lost() : Response.json(grants({ userId: OTHER_USER_ID, programs: [programGrant()] }))),
      [`DELETE /admin/access/users/${OTHER_USER_ID}/programs/${PROGRAM_ID}`]: () => {
        offline = true;
        return lost();
      },
    });
    await lookUp('#access-user-id', OTHER_USER_ID);
    await confirmThenCancel('[data-test="access-program-grant"]', '[data-test="access-revoke-program"]');
    await expect.poll(() => document.querySelector('[data-test="access-stale"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('[data-test="access-reload"]', '#access-admin-title');
  });

  it('moves focus from Reload in a dialog to the problem it rewrote, once the reload button goes', async () => {
    let offline = false;
    await open('/admin/catalog', {
      'GET /courses/ZZ101': () => (offline ? lost() : Response.json({ ...SHARED_COURSE, memberships: [] })),
      'DELETE /admin/catalog/courses/ZZ101': () => {
        offline = true;
        return lost();
      },
    });
    await lookUp('#catalog-code', 'ZZ101');
    await expect.poll(() => document.querySelector('[data-test="catalog-delete"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-test="catalog-delete"]')!.click();
    await expect.poll(() => document.querySelector('dialog[open] [data-test="confirm-yes"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('dialog[open] [data-test="confirm-yes"]')!.click();
    await expect.poll(() => document.querySelector('dialog[open] [data-test="admin-reload"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('dialog[open] [data-test="admin-reload"]', 'dialog[open] [data-test="admin-problem"]');
  });

  it.each([
    { where: 'the problem it rewrote', found: 'not saved', landed: false, target: '[data-test="access-user"] [data-test="admin-problem"]' },
    { where: 'the heading of the grants', found: 'saved', landed: true, target: '[data-test="access-user"] h3' },
  ])('moves focus from Reload under a lost grant to $where, once the reload finds it $found', async ({ landed, target }) => {
    let offline = false;
    let saved = grants({ userId: OTHER_USER_ID });
    await open('/admin/access', {
      [OTHER_GRANTS]: () => (offline ? lost() : Response.json(saved)),
      [`PUT /admin/access/users/${OTHER_USER_ID}/global/catalog_maintainer`]: () => {
        offline = true;
        if (landed) saved = grants({ userId: OTHER_USER_ID, permissions: [globalGrant('catalog_maintainer')] });
        return lost();
      },
    });
    await lookUp('#access-user-id', OTHER_USER_ID);
    await expect.poll(() => document.querySelector('[data-test="access-grant-catalog_maintainer"]')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('[data-test="access-grant-catalog_maintainer"]')!.click();
    await expect.poll(() => document.querySelector('[data-test="access-user"] [data-test="admin-reload"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('[data-test="access-user"] [data-test="admin-reload"]', target);
  });

  it('moves focus from Reload under a lost course link to the code box, once the reload finds it saved', async () => {
    await page.viewport(1280, 800);
    let offline = false;
    let saved = WIDE;
    await open('/admin/curriculum', {
      'GET /programs/ZZPROG/curricula/2024': () => (offline ? lost() : Response.json(saved)),
      [`PUT ${COHORT}/requirement-groups/${GROUP_BASE_ID}/courses/ZZ104`]: () => {
        offline = true;
        saved = curriculum([{ ...BASE_GROUP, courses: [...BASE_GROUP.courses, course('ZZ104')] }]);
        return lost();
      },
    });
    await lookUp('#link-code', 'ZZ104');
    await expect.poll(() => document.querySelector('[data-test="group-panel"] [data-test="admin-reload"]')).not.toBeNull();
    offline = false;
    await pressAndExpectFocusOn('[data-test="group-panel"] [data-test="admin-reload"]', '#link-code');
  });
});
