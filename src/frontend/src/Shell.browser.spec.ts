import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import type { ProgramList } from './curriculum/api.js';
import { createMemoryHistory, type Router } from 'vue-router';
import { createOmniCourseApp } from './app.js';
import { course as auditCourse, degreeAudit, group as auditGroup } from './audit/testing/fixtures.js';
import { calendar, event, REGISTRATION } from './calendar/testing/fixtures.js';
import { SESSION_ACCOUNT_KEY, SESSION_STORAGE_KEY } from './auth/store.js';
import { authResult, session } from './auth/testing/fixtures.js';
import { createAppRouter } from './router.js';
import { NOT_STARTED } from './onboarding/api.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { mockApi, sentBody } from './testing/fetch.js';
import { HEALTHY } from './testing/health.js';

const LONG = 'Mônhọcthửcótênrấtdàikhôngcóchỗngắtdòngnàocảđểthửbềrộng';
const ROWS = [
  { courseCode: 'ZZ101', courseName: LONG, credits: 4, result: 'graded', grade: 8.5, term: { year: 2024, number: 1 } },
  { courseCode: 'ZZ102', courseName: 'Môn thử hai', credits: 3, result: 'in_progress', grade: null, term: { year: 2025, number: 3 } },
];
const LONG_GROUP = 'Nhóm thử có tên rất dài để xem tiêu đề nhóm xuống dòng thế nào trên điện thoại';
const course = (code: string, nameVi: string) => ({ code, nameVi, nameEn: null, credits: 4, theoryPeriods: 45, labPeriods: 30, exercisePeriods: null, projectPeriods: null, offeringTerms: null });
const SHEET_MARGIN_X = 6;
const ABOVE_THE_SHEET = { x: 20, y: -200 };

const CURRICULUM = {
  id: '00000000-0000-4000-8000-0000000000c1',
  code: 'APCS2024',
  program: { code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null },
  cohortYear: 2024,
  nameVi: 'CTĐT thử khóa 2024',
  nameEn: null,
  language: 'en',
  totalCreditsMin: 163,
  requirementGroups: [
    { id: '00000000-0000-4000-8000-000000000a01', name: 'Kiến thức Math', kind: 'compulsory', creditsTotal: 8, creditsTotalMin: null, officialNotes: null, courses: [course('ZZ101', 'Giải tích thử'), course('ZZ102', LONG)] },
    { id: '00000000-0000-4000-8000-000000000a02', name: LONG_GROUP, kind: 'elective', creditsTotal: null, creditsTotalMin: 12, officialNotes: LONG_GROUP, courses: [course('ZZ414', 'Học máy thử')] },
  ],
};
const PROGRAMS = {
  programs: [{ code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null, trainingType: 'advanced', cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }],
} satisfies ProgramList;
const BASE_AUDIT = degreeAudit();
const LONG_GROUP_ID = '00000000-0000-4000-8000-000000000a09';
const AUDIT = degreeAudit({
  groups: [
    ...BASE_AUDIT.groups,
    auditGroup(LONG_GROUP_ID, LONG_GROUP, {
      courses: [auditCourse('ZZ777', { nameVi: LONG, countsTowardTotal: false, countsTowardGpa: false, status: 'counted_in_other_group', countedInGroupId: BASE_AUDIT.groups[0]!.id })],
    }),
  ],
  graduation: {
    ...BASE_AUDIT.graduation,
    unmet: [{ id: `group:${LONG_GROUP_ID}`, kind: 'requirement_group', subjectId: LONG_GROUP_ID, description: `Requirement group "${LONG_GROUP}"`, citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b', status: 'not_met' }, ...BASE_AUDIT.graduation.unmet],
  },
});
const SESSIONS = [
  session({ current: true }),
  session({ id: '00000000-0000-4000-8000-0000000000b2', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1' }),
];

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;

afterEach(() => {
  app?.unmount();
  host?.remove();
  app = host = undefined;
});

async function open(path: string, { signedIn = true, routes = {} as Record<string, unknown> } = {}): Promise<Router> {
  sessionStorage.removeItem(SESSION_ACCOUNT_KEY);
  if (signedIn) sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
  else sessionStorage.removeItem(SESSION_STORAGE_KEY);
  mockApi({
    'POST /auth/refresh': () => Response.json(authResult()),
    'GET /health': HEALTHY,
    'GET /guides': { guides: [] },
    'GET /auth/sessions': SESSIONS,
    'GET /users/me/transcript': { rows: ROWS },
    'GET /users/me/onboarding': onboarding(),
    'GET /programs': PROGRAMS,
    'GET /programs/APCS/curricula/2024': CURRICULUM,
    'GET /users/me/audit': AUDIT,
    'GET /admin/grants': { userId: authResult().user.id, programs: [], permissions: [] },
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

describe('the new screens at a phone width and on a desktop', () => {
  const pages: [string, boolean, string, Record<string, unknown>?][] = [
    ['/', false, 'Biết chính xác còn thiếu gì để tốt nghiệp.'],
    ['/sign-in', false, 'Đăng nhập'],
    ['/sign-up', false, 'Tạo tài khoản'],
    ['/guides', true, 'Hướng dẫn thủ tục'],
    ['/settings', true, 'Cài đặt'],
    ['/transcript', true, 'Bảng điểm'],
    ['/explorer', true, 'Chương trình đào tạo'],
    ['/dashboard', true, 'Tổng quan'],
    ['/audit', true, 'Xét tốt nghiệp'],
    ['/calendar', true, 'Lịch', { 'GET /academic-calendar': calendar([REGISTRATION, event({ id: 'zz-long', kind: 'other', startsOn: '2026-11-11', title: LONG })]) }],
    ['/onboarding', true, 'Chương trình học', { 'POST /auth/refresh': () => Response.json(authResult({ onboarding: NOT_STARTED })) }],
  ];

  it.each([400, 1280])('never scroll sideways at %i px, in either theme', async (width) => {
    await page.viewport(width, 800);
    for (const theme of ['light', 'dark']) {
      localStorage.setItem('omnicourse.theme', theme);
      for (const [path, signedIn, heading, routes] of pages) {
        await open(path, { signedIn, routes });
        await expect.element(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        if (path === '/dashboard' || path === '/audit') {
          await expect.poll(() => document.querySelectorAll('[data-test="group"]').length).toBe(AUDIT.groups.length);
          expect(document.body.textContent).toContain(LONG_GROUP);
        }
        if (path === '/calendar') await expect.poll(() => document.querySelector('[data-test="week"]')).toBeTruthy();
        if (path === '/transcript') {
          await page.getByRole('button', { name: 'Cập nhật bảng điểm' }).click();
          await page.getByRole('button', { name: 'Thêm dòng' }).click();
          await expect.poll(() => document.querySelector('[data-test="rows"]')?.textContent).toContain('Cần sửa:');
          expect([...document.querySelectorAll('input')].some((input) => input.value === LONG)).toBe(true);
          const wrap = document.querySelector('.review-card .table-wrap')!;
          expect(wrap.scrollWidth, `the review table at ${width} px`).toBeLessThanOrEqual(wrap.clientWidth);
        }
        expect(document.documentElement.dataset.theme).toBe(theme);
        expect(document.documentElement.scrollWidth, `${path} at ${width} px`).toBeLessThanOrEqual(window.innerWidth);
        close();
      }
    }
  });

  it('shows the sidebar on a desktop and the tab bar on a phone', async () => {
    await page.viewport(1280, 800);
    await open('/settings');
    await expect.element(page.getByRole('banner').getByRole('link', { name: 'Bảng điểm' })).toBeVisible();
    close();

    await page.viewport(400, 800);
    await open('/settings');
    const tabs = page.getByRole('navigation', { name: 'Điều hướng nhanh' });
    await expect.element(tabs.getByRole('button', { name: 'Thêm' })).toHaveAttribute('aria-current', 'page');
    const items = [...(tabs.element() as HTMLElement).children] as HTMLElement[];
    expect(items.map((item) => item.textContent?.trim())).toEqual(['Tổng quan', 'Lộ trình', 'Tốt nghiệp', 'Chương trình', 'Thêm']);
    expect(new Set(items.map((item) => Math.round(item.getBoundingClientRect().top))).size).toBe(1);
    await expect.element(page.getByRole('navigation', { name: 'Điều hướng chính' })).not.toBeInTheDocument();
  });

  it.each([
    ['vi', 'Điều hướng nhanh'],
    ['en', 'Quick navigation'],
  ])('fits every tab label in its tab at 400 px in %s', async (lang, name) => {
    localStorage.setItem('omnicourse.lang', lang);
    await page.viewport(400, 800);
    await open('/dashboard');
    const tabs = page.getByRole('navigation', { name });
    await expect.element(tabs).toBeVisible();
    const items = [...(tabs.element() as HTMLElement).children] as HTMLElement[];
    expect(items).toHaveLength(5);
    for (const item of items) {
      const label = item.querySelector('span')!;
      const what = item.textContent?.trim() ?? '';
      expect(label.scrollWidth, what).toBeLessThanOrEqual(label.clientWidth);
      expect(label.getBoundingClientRect().left, what).toBeGreaterThanOrEqual(item.getBoundingClientRect().left);
      expect(label.getBoundingClientRect().right, what).toBeLessThanOrEqual(item.getBoundingClientRect().right);
      if (item.getAttribute('href') === '/audit') {
        const range = document.createRange();
        range.selectNodeContents(label);
        expect(new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size, `${what} on one line`).toBe(1);
      }
    }
  });

  it('keeps the More sheet open on a tap in its margin, beside the links', async () => {
    await page.viewport(400, 800);
    await open('/dashboard');
    await page.getByRole('navigation', { name: 'Điều hướng nhanh' }).getByRole('button', { name: 'Thêm' }).click();
    const sheet = page.getByRole('dialog', { name: 'Thêm' });
    await expect.element(sheet).toBeVisible();
    const dialog = sheet.element() as HTMLDialogElement;
    const list = dialog.querySelector('.more-list')!.getBoundingClientRect();
    const box = dialog.getBoundingClientRect();
    await sheet.click({ position: { x: SHEET_MARGIN_X, y: Math.round(list.top - box.top + list.height / 2) } });
    expect(dialog.open).toBe(true);
    await sheet.click({ position: ABOVE_THE_SHEET });
    await expect.poll(() => dialog.open).toBe(false);
  });

  it('scrolls a linked group below the phone top bar, not under it', async () => {
    await page.viewport(400, 800);
    const target = AUDIT.groups.find((g) => g.name === 'Kiến thức Math')!;
    await open(`/audit#group-${target.id}`);
    await expect.poll(() => document.querySelectorAll('[data-test="group"]').length).toBe(AUDIT.groups.length);
    const bar = document.querySelector('.mobile-top')!;
    const section = document.getElementById(`group-${target.id}`)!;
    await expect.poll(() => Math.abs(section.getBoundingClientRect().top - bar.getBoundingClientRect().bottom)).toBeLessThan(40);
    expect(section.getBoundingClientRect().top).toBeGreaterThanOrEqual(bar.getBoundingClientRect().bottom);
  });

  it('opens More as a modal sheet that traps focus, closes on Escape and gives focus back', async () => {
    await page.viewport(400, 800);
    await open('/dashboard');
    const button = page.getByRole('navigation', { name: 'Điều hướng nhanh' }).getByRole('button', { name: 'Thêm' });
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();

    const sheet = page.getByRole('dialog', { name: 'Thêm' });
    await expect.element(sheet).toBeVisible();
    await expect.element(button).toHaveAttribute('aria-expanded', 'true');
    const dialog = sheet.element() as HTMLDialogElement;
    expect(dialog.matches(':modal')).toBe(true);
    expect(dialog.contains(document.activeElement)).toBe(true);
    const behind = document.querySelector<HTMLElement>('.tabbar a')!;
    behind.focus();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await expect.element(sheet.getByRole('link', { name: 'Bảng điểm' })).toBeVisible();
    await expect.element(sheet.getByRole('link', { name: 'Hướng dẫn' })).toBeVisible();
    await expect.element(sheet.getByRole('link', { name: 'Cài đặt' })).toBeVisible();

    await userEvent.keyboard('{Escape}');
    await expect.poll(() => dialog.open).toBe(false);
    await expect.element(button).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(button.element());

    await button.click();
    await sheet.getByRole('link', { name: 'Hướng dẫn' }).click();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Hướng dẫn thủ tục' })).toBeVisible();
    await expect.poll(() => dialog.open).toBe(false);
    await expect.element(button).toHaveAttribute('aria-current', 'page');
  });

  it.each([360, 1280, 1440])('keeps the transcript counts clear of its actions at %i px', async (width) => {
    await page.viewport(width, 800);
    await open('/transcript');
    await page.getByRole('button', { name: 'Cập nhật bảng điểm' }).click();
    await page.getByRole('button', { name: 'Thêm dòng' }).click();
    await expect.element(page.getByRole('button', { name: 'Hủy thay đổi' })).toBeVisible();
    const strip = document.querySelector('.status-strip')!.getBoundingClientRect();
    const counts = [...document.querySelectorAll('.counts li')].map((li) => li.getBoundingClientRect());
    const actions = [...document.querySelectorAll('.head-actions button')].map((button) => button.getBoundingClientRect());
    const overlap = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    for (const box of [...counts, ...actions]) {
      expect(box.left).toBeGreaterThanOrEqual(strip.left);
      expect(box.right).toBeLessThanOrEqual(strip.right);
    }
    for (const count of counts) expect(actions.some((action) => overlap(count, action))).toBe(false);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });

  it('keeps every sidebar label for screen readers when the rail is narrow', async () => {
    await page.viewport(1280, 800);
    await open('/transcript');
    await expect.element(page.getByRole('heading', { level: 1, name: 'Bảng điểm' })).toBeVisible();
    await userEvent.keyboard('[[');
    const side = page.getByRole('banner');
    await expect.poll(() => (side.element() as HTMLElement).getBoundingClientRect().width).toBeLessThan(100);
    await expect.element(side.getByRole('link', { name: 'Hướng dẫn' })).toBeInTheDocument();
    await expect.element(side.getByRole('button', { name: 'Thu gọn' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the page filling the window, and the unread count on the bell, when the rail is narrow', async () => {
    await page.viewport(1280, 800);
    await open('/transcript', { routes: { 'GET /notifications/unread-count': { unread: 3 } } });
    await expect.element(page.getByRole('heading', { level: 1, name: 'Bảng điểm' })).toBeVisible();
    await userEvent.keyboard('[[');
    const side = page.getByRole('banner');
    await expect.poll(() => (side.element() as HTMLElement).getBoundingClientRect().width).toBeLessThan(100);

    const frame = document.querySelector('.frame')!.getBoundingClientRect();
    expect(frame.left).toBe(0);
    expect(frame.width).toBe(document.documentElement.clientWidth);

    await expect.poll(() => document.querySelector('.side .bell .badge')).toBeTruthy();
    const bell = document.querySelector('.side .bell')!.getBoundingClientRect();
    const badge = document.querySelector('.side .bell .badge')!.getBoundingClientRect();
    expect(badge.right).toBe(bell.right - 2);
    expect(badge.top).toBe(bell.top + 2);
  });
});

describe('dialogs in a real browser', () => {
  it('opens a course drawer from the explorer and closes it on Escape, giving focus back', async () => {
    await page.viewport(400, 800);
    await open('/explorer');
    await page.getByRole('searchbox').fill('ZZ414');
    const tile = page.getByRole('button', { name: /ZZ414/ });
    await tile.click();
    const drawer = page.getByRole('dialog', { name: 'Học máy thử' });
    await expect.element(drawer).toBeVisible();
    expect((drawer.element() as HTMLElement).getBoundingClientRect().width).toBeLessThanOrEqual(400);
    await userEvent.keyboard('{Escape}');
    await expect.element(drawer).not.toBeInTheDocument();
    await expect.element(tile).toHaveFocus();
  });

  it('moves focus into the deletion dialog, closes on Escape and gives focus back', async () => {
    await page.viewport(1280, 800);
    await open('/settings');
    const opener = page.getByRole('button', { name: 'Xóa tài khoản' });
    await opener.click();
    const dialog = page.getByRole('alertdialog', { name: 'Xóa tài khoản?' });
    await expect.element(dialog).toBeVisible();
    await expect.element(dialog.getByLabelText('Nhập mật khẩu để xác nhận')).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await expect.element(dialog).not.toBeInTheDocument();
    await expect.element(opener).toHaveFocus();
  });
});

describe('signing in and out (issue #13)', () => {
  it('sends a visitor from a private page to sign-in and back, then signs out', async () => {
    await page.viewport(1280, 800);
    const router = await open('/settings', {
      signedIn: false,
      routes: {
        'POST /auth/sign-in': (init: RequestInit) => {
          expect(sentBody(init)).toEqual({ email: 'zz-student@example.com', password: 'zz-password-1' });
          return Response.json(authResult());
        },
        'POST /auth/sign-out': () => new Response(null, { status: 204 }),
      },
    });
    await expect.element(page.getByRole('heading', { level: 1, name: 'Đăng nhập' })).toBeVisible();
    expect(router.currentRoute.value.fullPath).toBe('/sign-in?redirect=/settings');

    await page.getByLabelText('Email').fill('zz-student@example.com');
    await page.getByLabelText('Mật khẩu', { exact: true }).fill('zz-password-1');
    await page.getByRole('button', { name: 'Đăng nhập' }).click();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Cài đặt' })).toBeVisible();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBe('zz-token');

    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await expect.element(page.getByRole('heading', { level: 1, name: 'Biết chính xác còn thiếu gì để tốt nghiệp.' })).toBeVisible();
    await expect.element(page.getByRole('status').filter({ hasText: 'Đã đăng xuất.' })).toBeInTheDocument();
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
  });
});
