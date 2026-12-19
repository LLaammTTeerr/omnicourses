import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { nextTick, type App as VueApp } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { adminPrograms, curriculum, NO_GRANTS, PROGRAM_ADMIN } from './admin/testing/fixtures.js';
import { createOmniCourseApp } from './app.js';
import { degreeAudit, group } from './audit/testing/fixtures.js';
import { SESSION_STORAGE_KEY } from './auth/store.js';
import { authResult, user } from './auth/testing/fixtures.js';
import { LANG_STORAGE_KEY, type Lang } from './locale.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { issue, listItem, plan, PLAN_ID, report } from './plans/testing/fixtures.js';
import { createAppRouter } from './router.js';
import { mockApi } from './testing/fetch.js';
import { HEALTHY } from './testing/health.js';

const TEXT_SPACING_OVERRIDE = `
  * { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }
  p, li, dd, dt { margin-bottom: 2em !important; }
`;
const OVERFLOW_TOLERANCE_PX = 1;
const DESKTOP_WIDTH = 1280;
const PHONE_WIDTH = 360;
const VIEWPORT_HEIGHT = 800;
const WIDTHS = [DESKTOP_WIDTH, PHONE_WIDTH];
const LANGS: readonly Lang[] = ['en', 'vi'];

const LONG_DISPLAY_NAME = 'Test Student With A Long Display Name';
const GRADUATION_GROUP_ID = '00000000-0000-4000-8000-000000000a0f';
const PLAN_VIOLATIONS = 9;
const BASE_AUDIT = degreeAudit();
const AUDIT = degreeAudit({ groups: [...BASE_AUDIT.groups, group(GRADUATION_GROUP_ID, 'Kiến thức tốt nghiệp', { requiredCredits: 10, remainingCredits: 10 })] });
const PLAN_ISSUES = report({ issues: Array.from({ length: PLAN_VIOLATIONS }, () => issue({ code: 'requirement_not_covered', kind: 'violation' })) });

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

describe('text spaced as wide as WCAG 2.2 SC 1.4.12 lets a reader set it', () => {
  it.each(LANGS)('keeps each phone tab label and the brand inside their controls at 360 px (%s)', async (lang) => {
    await open({ path: '/dashboard', lang, width: PHONE_WIDTH, routes: STUDENT_ROUTES });
    await expect.poll(() => all('.tabbar > :is(a, button)').length).toBeGreaterThan(0);
    await document.fonts.ready;

    for (const tab of all('.tabbar > :is(a, button)')) expectWhole(tab.querySelector('span')!, tab);
    const brand = document.querySelector('.mobile-top .brand')!;
    const name = brand.querySelector('.name')!;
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

  it('keeps the account name on one line while the rail is narrow or opening, then shows it whole', async () => {
    await open({ path: '/dashboard', lang: 'en', width: DESKTOP_WIDTH, routes: STUDENT_ROUTES });
    await expect.poll(() => document.querySelector('.side .me b')?.textContent).toBe(LONG_DISPLAY_NAME);
    await document.fonts.ready;
    const account = document.querySelector('.side .me')!;
    const name = account.querySelector('b')!;
    const rail = document.querySelector('.side')!;
    const railButton = rail.querySelector<HTMLButtonElement>('.side-toggle[aria-pressed]')!;
    const frame = document.querySelector('.frame')!;
    const railTarget = () => Number.parseFloat(getComputedStyle(frame).getPropertyValue('--side'));

    railButton.click();
    await nextTick();
    await transitionsEnd(frame);
    expect(rail.getBoundingClientRect().width).toBe(railTarget());
    expect(lineCount(name), 'in the narrow rail').toBe(1);

    railButton.click();
    await nextTick();
    expect(rail.getBoundingClientRect().width, 'the rail is still opening').toBeLessThan(railTarget());
    expect(lineCount(name), 'while the rail opens').toBe(1);
    await transitionsEnd(frame, name);
    expect(lineCount(name), 'in the open rail').toBeGreaterThan(1);
    expectWhole(name, account);
  });

  describe.each(WIDTHS)('on the dashboard at %i px', (width) => {
    it.each(LANGS)('shows every attention title, group name and group key whole (%s)', async (lang) => {
      await open({ path: '/dashboard', lang, width, routes: STUDENT_ROUTES });
      await expect.poll(() => document.querySelector('.db-attn .tl span')?.textContent).toBe(String(PLAN_VIOLATIONS));
      await expect.poll(() => all('[data-test="group"]').length).toBe(AUDIT.groups.length);
      await document.fonts.ready;

      for (const item of all('.db-attn a')) expectWhole(item.querySelector('.copy b')!, item);
      for (const summary of all('[data-test="group"] summary')) expectWhole(summary.querySelector('.nm')!, summary);
      for (const key of all('.db-key a')) expectWhole(key.querySelector('span')!, key);
      expectNoSidewaysScroll();
    });
  });

  it.each(LANGS)('keeps the visitor header on the screen at 360 px (%s)', async (lang) => {
    await open({ path: '/', lang, width: PHONE_WIDTH, routes: VISITOR_ROUTES, signedIn: false });
    await expect.poll(() => all('.pub-head .end .btn.primary').length).toBe(1);
    await document.fonts.ready;

    for (const control of all('.pub-head .end > :is(a, button)')) expectWhole(control, control);
    expectNoSidewaysScroll();
  });

  it.each(LANGS)('keeps the requirement group actions on the screen at 360 px (%s)', async (lang) => {
    await open({ path: '/admin/curriculum', lang, width: PHONE_WIDTH, routes: PROGRAM_ADMIN_ROUTES });
    await expect.poll(() => document.querySelector('[data-test="open-import"]')).toBeTruthy();
    await document.fonts.ready;

    for (const action of document.querySelector('[data-test="open-import"]')!.parentElement!.children) expectWhole(action, action);
    expectNoSidewaysScroll();
  });
});
