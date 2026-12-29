import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { createPinia } from 'pinia';
import { RouterView } from 'vue-router';
import { onboarding } from '../onboarding/testing/fixtures.js';
import ToastHost from '../shell/ToastHost.vue';
import { useToast } from '../shell/toast.js';
import '../styles.css';
import { textContrast } from '../testing/contrast.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { applyTextSpacing } from '../testing/text-spacing.js';
import { PLAN_NAME_MAX_CODE_POINTS } from './actions.js';
import type { PlanIssues, PlanListItem, PlanTerm } from './api.js';
import DeletePlanDialog from './DeletePlanDialog.vue';
import { CORE_GROUP, course, CURRICULUM, curriculumCourse, ELECTIVE_GROUP, issue, listItem, OTHER_ID, plan, PLAN_ID, report, summary } from './testing/fixtures.js';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 800;
const MOUSE_POINTER = '(hover: hover) and (pointer: fine)';
const PAGE_DRAG_SELECTOR = 'body.dragging';
const TEXT_CONTRAST_MIN = 4.5;
const PIXEL_TOLERANCE = 1;
const LIST_THAT_SCROLLS = 30;
const NO_AUDIT = status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' });
const TAKEN_BEFORE = {
  credits: { accumulated: 0, towardTotal: 0, inProgressTowardTotal: 0, totalRequired: 20, remaining: 20, yearLevel: 1 },
  terms: [{ term: { year: 2025, number: 1 }, cumulativeAccumulatedCredits: 0, inProgressCourseCodes: [], attempts: [{ code: 'ZZ101', passed: false }] }],
  groups: [{ courses: [{ code: 'ZZ101', nameVi: 'Học phần thử đã học', nameEn: null, credits: 4, status: 'failed', grade: 3.5 }] }],
};

const SAVED: PlanTerm[] = [
  { term: { year: 2026, number: 1 }, placements: [course('ZZ101'), course('ZZ102')] },
  { term: { year: 2026, number: 2 }, placements: [course('ZZ201')] },
];

const REPORT: PlanIssues = report({
  terms: [
    { term: { year: 2026, number: 1 }, kind: 'main', credits: 8, caps: { min: 10, max: 22 } },
    { term: { year: 2026, number: 2 }, kind: 'main', credits: 3, caps: { min: 10, max: 22 } },
  ],
  issues: [
    issue({
      code: 'prerequisite_not_met',
      kind: 'violation',
      term: { year: 2026, number: 1 },
      position: 1,
      courseCode: 'ZZ102',
      missingCourseCodes: ['ZZ101'],
      citation: 'QĐ 1175/QĐ-KHTN Điều 3.1.c',
    }),
  ],
  coverage: {
    groups: [
      { id: CORE_GROUP, name: 'Kiến thức Computer Science (A): bắt buộc', nameEn: null, kind: 'compulsory', requiredCredits: 11, credits: 11, remainingCredits: 0, met: true },
      { id: ELECTIVE_GROUP, name: 'Tự chọn Computer Science (C)', nameEn: null, kind: 'elective', requiredCredits: 4, credits: 0, remainingCredits: 4, met: false },
    ],
    combinedMinimums: [],
    totalRequired: 20,
    totalCredits: 11,
    totalRemaining: 9,
    graduation: 'not_yet',
  },
});

const FOCUS_RING_PX = 3;

describe('long plan names on a phone', () => {
  const HELD_LINES = 3;
  let wrapper: VueWrapper | undefined;

  afterEach(async () => {
    wrapper?.unmount();
    wrapper = undefined;
    await page.viewport(DESKTOP, HEIGHT);
  });

  it('wraps a name with no space inside the toast', async () => {
    await page.viewport(PHONE, HEIGHT);
    const pinia = createPinia();
    wrapper = mount(ToastHost, { attachTo: document.body, global: { plugins: [pinia], stubs: { transition: false } } });
    useToast(pinia).show('a'.repeat(PLAN_NAME_MAX_CODE_POINTS));
    await wrapper.vm.$nextTick();
    expect(wrapper.element.scrollWidth).toBeLessThanOrEqual(wrapper.element.clientWidth);
  });

  it('shows no sliver of a fourth line in the delete dialog', async () => {
    await page.viewport(PHONE, HEIGHT);
    const name = 'Kế hoạch học vượt '.repeat(6).slice(0, PLAN_NAME_MAX_CODE_POINTS);
    wrapper = mount(DeletePlanDialog, { attachTo: document.body, props: { open: true, name, busy: false, error: null }, global: { plugins: [createPinia()] } });
    await wrapper.vm.$nextTick();
    const quote = wrapper.get('[data-test="delete-name"]').element;
    expect(quote.scrollHeight).toBeGreaterThan(quote.clientHeight);
    expect(quote.clientHeight).toBeLessThanOrEqual(HELD_LINES * parseFloat(getComputedStyle(quote).lineHeight) + PIXEL_TOLERANCE);
  });
});

const LONG_CITATION = 'Chương trình đào tạo: Kiến thức tốt nghiệp; thông báo của Bộ phận Giáo vụ';

async function expectFocusBackFromDialog(w: VueWrapper, opener: string, dialog: string): Promise<void> {
  const trigger = w.get<HTMLButtonElement>(opener).element;
  expect(document.activeElement).not.toBe(trigger);
  trigger.click();
  await expect.poll(() => w.find(`${dialog}[open]`).exists()).toBe(true);

  await userEvent.keyboard('{Escape}');

  await expect.poll(() => w.find(`${dialog}[open]`).exists()).toBe(false);
  expect(document.activeElement).toBe(trigger);
}

describe('PlanEditorView and StatusStrip in a real browser', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    host = document.createElement('div');
    document.body.append(host);
  });

  afterEach(async () => {
    await page.viewport(DESKTOP, HEIGHT);
    wrapper?.unmount();
    wrapper = undefined;
    host.remove();
    vi.restoreAllMocks();
  });

  async function mountEditor(width: number, routes: Record<string, unknown> = {}) {
    await page.viewport(width, HEIGHT);
    mockApi({
      [`GET /plans/${PLAN_ID}`]: plan(SAVED),
      [`GET /plans/${PLAN_ID}/issues`]: REPORT,
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/transcript': { rows: [] },
      'GET /plans': { plans: [summary(), summary({ id: OTHER_ID, name: 'Kế hoạch so sánh tải học kỳ' })] },
      'GET /users/me/audit': NO_AUDIT,
      ...routes,
    });
    const app = await setup(`/plans/${PLAN_ID}`);
    wrapper = mount(RouterView, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
    return wrapper;
  }

  async function render(width: number, audit: unknown = NO_AUDIT) {
    const w = await mountEditor(width, { 'GET /users/me/audit': audit });
    await vi.waitFor(() => expect(w.find('[data-test="estimate"]').exists()).toBe(true));
    return w;
  }

  it.each(['light', 'dark'])('keeps previous plan results readable while a save is checked (%s, #613)', async (theme) => {
    document.documentElement.dataset.theme = theme;
    let answer!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => (answer = resolve));
    const w = await mountEditor(DESKTOP, { [`PUT /plans/${PLAN_ID}/placements`]: () => pending });
    const estimate = '[data-test="estimate"]';
    const later = '[data-test="tile-ZZ102"] [data-test="later"]';
    try {
      await expect.poll(() => w.find(estimate).exists() && w.find(later).exists()).toBe(true);
      const strip = stripHeight();
      await w.get(later).trigger('click');
      await expect.poll(() => w.find('[data-test="checking"]').exists()).toBe(true);
      expect(Math.abs(stripHeight() - strip)).toBeLessThanOrEqual(PIXEL_TOLERANCE);

      for (const selector of [`${estimate} b`, '.legend li', '[data-test="load"]', '[data-test="coverage"] h3']) {
        expect(w.findAll(selector).length).toBeGreaterThan(0);
        for (const text of w.findAll(selector)) expect(textContrast(text.element), text.text()).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      }
    } finally {
      answer(Response.json({ ...plan(SAVED), check: REPORT }));
      delete document.documentElement.dataset.theme;
    }
  });

  it.each(['light', 'dark'])('fills progress in the accent or the group hue, and stripes what is only planned (%s)', async (theme) => {
    document.documentElement.dataset.theme = theme;
    try {
      const w = await render(DESKTOP);
      await openPanel(w, 'issues');
      await expect.poll(() => w.find('[data-test="coverage-group"] .progress-part').exists()).toBe(true);
      const hue = (selector: string) => getComputedStyle(w.get(selector).element).getPropertyValue('--c');
      const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name);
      expect(hue('.cap .progress-part')).toBe(token('--acc'));
      expect(hue('[data-test="strip-credits"] .tone-planned')).toBe(token('--acc'));
      expect(hue('[data-test="coverage-group"] .tone-planned')).toBe(token('--core'));
      for (const part of w.findAll('.tone-planned')) expect(getComputedStyle(part.element).backgroundImage).toContain('repeating-linear-gradient');
      expect(getComputedStyle(w.get('.legend .planned').element, '::before').backgroundImage).toContain('repeating-linear-gradient');
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  const curriculumShown = (w: VueWrapper) => w.find('[data-test="courses-count"]').exists() || w.get('[data-test="courses-toggle"]').isVisible();

  async function openPanel(w: VueWrapper, name: 'courses' | 'issues'): Promise<void> {
    const toggle = `[data-test="${name}-toggle"]`;
    await expect.poll(() => w.find(toggle).exists()).toBe(true);
    if (w.get(toggle).attributes('aria-expanded') !== 'true') await w.get(toggle).trigger('click');
  }

  async function renderWithCheckHeld(width: number) {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let answer!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => (answer = resolve));
    let asked = 0;
    const w = await mountEditor(width, { [`GET /plans/${PLAN_ID}/issues`]: () => (asked++ === 0 ? new Response(null, { status: 503 }) : pending) });
    await vi.waitFor(() => expect(w.find('[data-test="strip-failed"]').exists()).toBe(true));
    await vi.waitFor(() => expect(curriculumShown(w)).toBe(true));
    await w.get('[data-test="strip-failed"] button').trigger('click');
    await vi.waitFor(() => expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(true));
    return { w, answer };
  }

  const box = (el: Element) => el.getBoundingClientRect();
  const boardTop = () => box(host.querySelector('.planner-layout')!).top;
  const stripHeight = () => box(host.querySelector('[data-test="status-strip"]')!).height;

  it.each([
    { opener: '[data-test="new-plan"]', dialog: 'dialog[aria-labelledby="plan-name-title"]' },
    { opener: '[data-test="delete-plan"]', dialog: 'dialog[aria-labelledby="delete-plan-title"]' },
    { opener: '[data-test="share-plan"]', dialog: 'dialog[data-test="share-dialog"]' },
  ])('restores focus to $opener after closing the editor dialog (#408)', async ({ opener, dialog }) => {
    const w = await mountEditor(DESKTOP, {
      [`GET /plans/${PLAN_ID}/share`]: { share: null },
    });
    await expect.poll(() => w.find(opener).exists()).toBe(true);
    await expectFocusBackFromDialog(w, opener, dialog);
  });

  it.each([PHONE, DESKTOP])('offers a checked issue move by keyboard within the viewport at %i px', async (width) => {
    localStorage.setItem('oc-planner-rail', 'check');
    const destination = SAVED[1]!.term;
    const checked = report();
    const sent: PlanTerm[][] = [];
    const w = await mountEditor(width, {
      [`POST /plans/${PLAN_ID}/issues/drops`]: { reports: [{ term: destination, issues: checked }] },
      [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
        const { terms } = sentBody(init) as { terms: PlanTerm[] };
        sent.push(terms);
        return Response.json({ ...plan(terms), check: checked });
      },
    });
    await openPanel(w, 'issues');
    const find = '[data-test="check-issue-move"]';
    const apply = '[data-test="apply-issue-move"]';
    await expect.poll(() => w.find(find).exists()).toBe(true);
    w.get<HTMLButtonElement>(find).element.focus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => w.find(apply).exists()).toBe(true);
    expect(sent).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    await userEvent.keyboard('{Tab}');
    expect(document.activeElement).toBe(w.get(apply).element);
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]!.find((row) => row.term.number === destination.number)?.placements).toContainEqual(course('ZZ102'));
    await expect.poll(() => document.activeElement).toBe(w.get('[data-test="tile-ZZ102"]').element);
  });

  it.each([PHONE, DESKTOP])('keeps the full tray course name inside its card with wider spacing at %i px', async (width) => {
    const longName = 'Xác suất thống kê ứng dụng dành cho kỹ sư và nhà khoa học trong nghiên cứu thực nghiệm';
    const [core, ...otherGroups] = CURRICULUM.requirementGroups;
    const longCourse = curriculumCourse('ZZ999', longName);
    const curriculum = { ...CURRICULUM, requirementGroups: [{ ...core!, courses: [...core!.courses, longCourse] }, ...otherGroups] };
    const spacing = applyTextSpacing();
    try {
      const w = await mountEditor(width, { 'GET /programs/APCS/curricula/2024': curriculum });
      await openPanel(w, 'courses');
      const tileSelector = '[data-test="pool-ZZ999"]';
      await expect.poll(() => w.find(tileSelector).exists()).toBe(true);
      const tile = w.get(tileSelector);
      const name = tile.get<HTMLElement>('.course-name').element;
      expect(name.textContent).toBe(longName);
      expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight);
      expect(box(name).bottom).toBeLessThanOrEqual(box(tile.element).bottom);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    } finally {
      spacing.remove();
    }
  });

  it.each([PHONE, DESKTOP])('keeps a long name off the status line in a course list long enough to scroll at %i px', async (width) => {
    const longName = 'Xác suất thống kê ứng dụng cho kỹ sư và nhà khoa học trong nghiên cứu liên ngành hiện đại';
    const [core, ...otherGroups] = CURRICULUM.requirementGroups;
    const many = Array.from({ length: LIST_THAT_SCROLLS }, (_, n) => curriculumCourse(`ZZ9${n + 10}`, longName));
    const curriculum = { ...CURRICULUM, requirementGroups: [{ ...core!, courses: [...core!.courses, ...many] }, ...otherGroups] };
    const w = await mountEditor(width, { 'GET /programs/APCS/curricula/2024': curriculum });
    await openPanel(w, 'courses');
    await expect.poll(() => w.find('[data-test="pool-ZZ910"]').exists()).toBe(true);
    const tile = w.get('[data-test="pool-ZZ910"]');
    const list = tile.element.closest('.side-scroll, dialog')!;
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    const line = tile.get('.course-line').element;
    expect(box(tile.get('.course-name').element).bottom).toBeLessThanOrEqual(box(line).top);
    expect(box(line).bottom).toBeLessThanOrEqual(box(tile.element).bottom);
    expect(box(line).height).toBeGreaterThanOrEqual(parseFloat(getComputedStyle(line).fontSize));
  });

  it.each([PHONE, DESKTOP])('renders the plan editor and status strip at %i px with no sideways scroll', async (width) => {
    const w = await render(width);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect(w.get('h1').text()).toBe('Kế hoạch thử');
    expect(w.find('[data-test="status-strip"]').exists()).toBe(true);
    expect(w.get('[data-test="save-state"]').text()).toBe('Đã lưu');
    expect(w.find('[data-test="tile-ZZ102"]').exists()).toBe(true);
    await openPanel(w, 'issues');
    expect(w.findAll('[data-test="coverage-group"]')).toHaveLength(2);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });

  it('shows the whole name of every requirement group in the plan check', async () => {
    const w = await render(DESKTOP);
    await openPanel(w, 'issues');
    const names = w.findAll('[data-test="coverage-group"] .nm').map((name) => name.element);
    expect(names).toHaveLength(2);
    for (const name of names) expect(getComputedStyle(name).whiteSpace).toBe('normal');
    for (const name of names) expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  });

  it('makes the plan tabs and the panel toggles as tall as a button', async () => {
    const w = await render(DESKTOP);
    const control = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--control'));
    const height = (selector: string) => w.get(selector).element.getBoundingClientRect().height;
    await expect.poll(() => w.find('[data-test="plan-tabs"] a').exists()).toBe(true);
    expect(height('[data-test="plan-tabs"] a')).toBe(control);
    expect(height('.panel-toggles')).toBe(control);
  });

  it.each([PHONE, DESKTOP])('shows a long source of an issue whole and inside its card at %i px (#748)', async (width) => {
    const cited = issue({ code: 'not_directly_after', kind: 'violation', term: { year: 2026, number: 2 }, position: 0, courseCode: 'ZZ201', missingCourseCodes: ['ZZ101'], citation: LONG_CITATION });
    localStorage.setItem('oc-planner-rail', 'check');
    const w = await mountEditor(width, { [`GET /plans/${PLAN_ID}/issues`]: { ...REPORT, issues: [cited] } });
    await openPanel(w, 'issues');
    await vi.waitFor(() => expect(w.find('[data-test="citation"]').exists()).toBe(true));
    const source = w.get('[data-test="citation"]').element;
    expect(source.getAttribute('aria-label') ?? source.textContent).toContain(LONG_CITATION);
    expect(source.scrollWidth).toBeLessThanOrEqual(source.clientWidth);
    expect(box(source).right).toBeLessThanOrEqual(box(source.closest('[data-test="issue-block"]')!).right + PIXEL_TOLERANCE);
  });

  it.each([PHONE, DESKTOP])('shows the whole problem of a course at %i px, clear of the move buttons a phone always shows', async (width) => {
    localStorage.setItem('oc-planner-rail', width === DESKTOP ? 'courses' : 'closed');
    const w = await render(width);
    await expect.poll(() => w.find('[data-test="tile-ZZ102"] [data-state="needs"]').exists()).toBe(true);
    const tile = w.get('[data-test="tile-ZZ102"]');
    const text = tile.get('.course-word').element;
    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
    if (width === PHONE) expect(box(text).right).toBeLessThanOrEqual(box(tile.get('.course-controls').element).left + PIXEL_TOLERANCE);
    expect(box(tile.get('.course-controls').element).right).toBeLessThanOrEqual(box(tile.element).right + PIXEL_TOLERANCE);
  });

  it.each([PHONE, DESKTOP])('starts the board in the first screen, and shows every term whole with no sideways scroll, at %i px', async (width) => {
    const w = await render(width);
    expect(boardTop()).toBeLessThan(HEIGHT / 2 + (width === PHONE ? HEIGHT / 8 : 0));
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    const board = w.get('.board').element;
    expect(board.scrollWidth).toBeLessThanOrEqual(board.clientWidth);
    const terms = w.findAll('.trow').map((term) => box(term.element));
    for (const term of terms) expect(term.right).toBeLessThanOrEqual(box(board).right + PIXEL_TOLERANCE);
    for (const name of w.findAll<HTMLElement>('.trow .course-name')) expect(name.element.scrollHeight).toBeLessThanOrEqual(name.element.clientHeight + PIXEL_TOLERANCE);
    const [first, second] = terms;
    expect(second!.top).toBeGreaterThanOrEqual(first!.bottom);
  });

  it('puts the plan controls of a phone on one row, with the first term and the button for the next one in view', async () => {
    const w = await render(PHONE);
    const box = (selector: string) => w.get(selector).element.getBoundingClientRect();
    const middles = ['plan-switch', 'courses-toggle', 'issues-toggle'].map((name) => box(`[data-test="${name}"]`)).map(({ top, height }) => top + height / 2);
    expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect(box('.panel-toggles').height).toBe(box('[data-test="plan-switch"]').height);
    expect(box('[data-test="undo"]').top).toBeLessThan(middles[0]!);
    expect(box('.trow').top).toBeLessThan(HEIGHT);
    expect(w.get('[data-test="plan-tabs"]').isVisible()).toBe(false);
    expect(box('[data-test="add-row"] span').width).toBeGreaterThan(0);
    await w.get('[data-test="add-row"]').trigger('click');
    await expect.poll(() => box('[data-test="add-row"]').bottom).toBeLessThanOrEqual(HEIGHT + PIXEL_TOLERANCE);
    expect(box('[data-test="add-row"]').right).toBeLessThanOrEqual(PHONE);
    expect(box('[data-test="add-row"] span').left).toBeGreaterThanOrEqual(box('[data-test="add-row"]').left);
  });

  it('opens the course list and the plan check of a phone as sheets, with the load of the term, and gives the board back', async () => {
    const w = await render(PHONE);
    expect(w.find('dialog[open]').exists()).toBe(false);
    const courses = w.get<HTMLButtonElement>('[data-test="courses-toggle"]');
    await userEvent.click(courses.element);
    await expect.poll(() => w.find('dialog[open] [data-test="tray"]').exists()).toBe(true);
    expect(w.get('dialog[open] [data-test="sheet-term-load"]').text()).toMatch(/\d+ \/ \d+ tín chỉ/);
    await expect.poll(() => Math.round(box(w.get('dialog[open]').element).bottom)).toBeLessThanOrEqual(HEIGHT);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => w.find('dialog[open]').exists()).toBe(false);
    expect(document.activeElement).toBe(courses.element);

    await userEvent.click(w.get('[data-test="issues-toggle"]').element);
    await expect.poll(() => w.find('dialog[open] [data-test="go-to"]').exists()).toBe(true);
    await userEvent.click(w.get('dialog[open] [data-test="go-to"]').element);
    await expect.poll(() => w.find('dialog[open]').exists()).toBe(false);
    await expect.poll(() => document.activeElement?.getAttribute('data-test')).toMatch(/^tile-/);
  });

  it('opens the list of plans from the phone button, closes it with Escape and gives focus back', async () => {
    const w = await render(PHONE);
    const button = w.get<HTMLButtonElement>('[data-test="plan-switch"]');
    await userEvent.click(button.element);
    expect(button.attributes('aria-expanded')).toBe('true');
    const menu = w.get('[data-test="plan-tabs"]').element.getBoundingClientRect();
    expect(menu.left).toBeGreaterThanOrEqual(0);
    expect(menu.right).toBeLessThanOrEqual(PHONE);
    await expectFocusBackFromDialog(w, '[data-test="new-plan"]', 'dialog[aria-labelledby="plan-name-title"]');
    expect(button.attributes('aria-expanded')).toBe('true');
    await userEvent.keyboard('{Escape}');
    expect(button.attributes('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button.element);
  });

  it.each([PHONE, DESKTOP])('keeps the course list and its longest group filter inside the panel at %i px', async (width) => {
    const longGroup = `Computer Science (A): bắt buộc, ${'nhóm học phần thử có tên rất dài '.repeat(4).trim()}`;
    const [first] = CURRICULUM.requirementGroups;
    const long = { ...first!, id: 'zz-long-group', name: longGroup, nameEn: null, courses: [curriculumCourse('ZZ998', 'Môn thử')] };
    const w = await mountEditor(width, { 'GET /programs/APCS/curricula/2024': { ...CURRICULUM, requirementGroups: [...CURRICULUM.requirementGroups, long] } });
    await openPanel(w, 'courses');
    await expect.poll(() => w.find('[data-test="pool-group"]').exists()).toBe(true);
    await userEvent.click(w.get('[data-test="pool-group"]').element);
    await expect.poll(() => w.findAll('.group-filter [role="option"]').some((option) => option.text().includes('nhóm học phần thử có tên rất dài'))).toBe(true);
    const tray = w.get('[data-test="tray"]').element;
    for (const option of w.findAll('.group-filter [role="option"]')) expect(box(option.element).right).toBeLessThanOrEqual(box(tray).right);
    for (const name of w.findAll('.group-filter .filter-label')) expect(name.element.scrollWidth).toBeLessThanOrEqual(name.element.clientWidth);
    await userEvent.click(w.findAll('.group-filter [role="option"]').find((option) => option.text().includes('nhóm học phần thử'))!.element);
    for (let el: Element | null = w.get('.group-filter').element; el && el !== tray.parentElement; el = el.parentElement) expect(el.scrollWidth, el.className).toBeLessThanOrEqual(el.clientWidth);
  });

  it('has a heading between the page title and the names of the terms', async () => {
    const w = await render(DESKTOP);
    const levels = w.findAll('h1, h2, h3').map((heading) => Number(heading.element.tagName[1]));
    expect(levels.every((level, i) => i === 0 || level - levels[i - 1]! <= 1)).toBe(true);
  });

  it('leaves room above the course search for its focus ring, so the scrolling panel does not cut it', async () => {
    const w = await render(DESKTOP);
    if (!w.find('#course-search').exists()) await w.get('[data-test="courses-toggle"]').trigger('click');
    const field = w.get('#course-search').element;
    const room = field.getBoundingClientRect().top - field.closest('.side-scroll')!.getBoundingClientRect().top;
    expect(room).toBeGreaterThanOrEqual(FOCUS_RING_PX);
  });

  it.each([PHONE, DESKTOP])('keeps the board where it is at %i px when the plan check arrives', async (width) => {
    const { w, answer } = await renderWithCheckHeld(width);
    const before = { board: boardTop(), strip: stripHeight() };
    answer(Response.json(REPORT));
    await vi.waitFor(() => expect(w.find('[data-test="estimate"]').exists()).toBe(true));
    expect.soft(Math.abs(boardTop() - before.board)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect.soft(Math.abs(stripHeight() - before.strip)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  it('holds the strip’s room with bare placeholders while the plan is checked, and drops them when the check fails', async () => {
    const { w, answer } = await renderWithCheckHeld(PHONE);
    const placeholders = w.findAll('[data-test="strip-placeholder"]');
    expect(placeholders.map((p) => [p.attributes('aria-hidden'), p.text()])).toEqual([
      ['true', ''],
      ['true', ''],
    ]);
    answer(new Response(null, { status: 503 }));
    await vi.waitFor(() => expect(w.find('[data-test="strip-failed"]').exists()).toBe(true));
    expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(false);
    expect(w.find('[data-test="estimate"]').exists()).toBe(false);
    expect(w.find('[data-test="strip-credits"]').exists()).toBe(false);
  });

  it.each(['light', 'dark'])('keeps the "taken before" note of a tile at 4.5:1 or more in the %s theme, also while another tile of its row is lifted', async (theme) => {
    document.documentElement.dataset.theme = theme;
    try {
      const w = await render(DESKTOP, TAKEN_BEFORE);
      await vi.waitFor(() => expect(w.find('[data-test="tile-ZZ101"] [data-test="tile-taken"]').exists()).toBe(true));
      const note = () => host.querySelector('[data-test="tile-ZZ101"] [data-test="tile-taken"]')!;
      expect(textContrast(note())).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      const row = note().closest('.trow')!;
      host.querySelector<HTMLElement>('[data-test="tile-ZZ102"]')!.focus();
      await userEvent.keyboard(' ');
      await vi.waitFor(() => expect(row.classList.contains('home')).toBe(true));
      expect(textContrast(note())).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      await userEvent.keyboard('{Escape}');
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('shows the grabbing cursor during a drag only where a mouse shows a cursor, so a touch drag does not restyle the whole page', async () => {
    const w = await render(DESKTOP);
    const tile = w.get('[data-test="tile-ZZ102"]').element;
    document.body.classList.add('dragging');
    try {
      expect(getComputedStyle(tile).cursor).toBe('grabbing');
    } finally {
      document.body.classList.remove('dragging');
    }
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]);
    const namesPageDrag = (rule: CSSRule) => rule instanceof CSSStyleRule && rule.selectorText.includes(PAGE_DRAG_SELECTOR);
    expect(rules.filter(namesPageDrag)).toEqual([]);
    const gated = rules.filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && [...rule.cssRules].some(namesPageDrag));
    expect(gated.map((rule) => rule.conditionText)).toEqual([MOUSE_POINTER]);
  });
});

describe('PlansView in a real browser: where focus goes after a plan is deleted (APG dialog pattern)', () => {
  const THIRD_ID = '00000000-0000-4000-8000-0000000000a3';
  const FIRST = listItem({ id: PLAN_ID, name: 'Kế hoạch bốn năm' });
  const SECOND = listItem({ id: OTHER_ID, name: 'Kế hoạch học vượt' });
  const THIRD = listItem({ id: THIRD_ID, name: 'Kế hoạch nhẹ tải' });
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  async function renderList(plans: PlanListItem[], options: Parameters<typeof setup>[1] = {}, path = '/plans/all') {
    mockApi({ 'GET /plans': { plans }, [`GET /plans/${PLAN_ID}/share`]: { share: null }, ...Object.fromEntries(plans.map((p) => [`DELETE /plans/${p.id}`, status(204)])) });
    const app = await setup(path, options);
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.findAll('[data-test="plan"]').length).toBe(plans.length);
    return wrapper;
  }

  it.each([
    { opener: 'new-plan', dialog: 'dialog[aria-labelledby="plan-name-title"]' },
    { opener: 'rename', dialog: 'dialog[aria-labelledby="plan-name-title"]' },
    { opener: 'delete', dialog: 'dialog[aria-labelledby="delete-plan-title"]' },
    { opener: 'share-plan-from-list', dialog: 'dialog[data-test="share-dialog"]' },
  ])('restores focus to $opener after closing the list dialog (#408)', async ({ opener, dialog }) => {
    const w = await renderList([FIRST], {}, '/plans/all?share=1');
    await expectFocusBackFromDialog(w, `[data-test="${opener}"]`, dialog);
  });

  async function deleteWithKeyboard(w: VueWrapper, name: string) {
    const card = w.findAll('[data-test="plan"]').find((c) => c.get('.plan-name').text() === name)!;
    (card.get('[data-test="delete"]').element as HTMLButtonElement).focus();
    await userEvent.keyboard('{Enter}');
    await expect.element(page.getByRole('button', { name: 'Giữ lộ trình' })).toHaveFocus();
    await userEvent.keyboard('{Tab}');
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => w.findAll('[data-test="plan"] .plan-name').map((link) => link.text())).not.toContain(name);
  }

  it.each([
    { deleted: SECOND, next: THIRD, where: 'the next plan' },
    { deleted: THIRD, next: SECOND, where: 'the plan before it when it was the last one' },
  ])('moves focus to $where', async ({ deleted, next }) => {
    const w = await renderList([FIRST, SECOND, THIRD]);
    await deleteWithKeyboard(w, deleted.name);
    await expect.element(page.getByRole('link', { name: next.name })).toHaveFocus();
  });

  it.each([PHONE, DESKTOP])('sets the two ways to a first plan apart, on one line where they fit, at %i px', async (width) => {
    await page.viewport(width, HEIGHT);
    const w = await renderList([]);
    await expect.poll(() => w.find('[data-test="generate-plan"]').exists()).toBe(true);
    const [empty, generated] = ['new-plan', 'generate-plan'].map((name) => w.get(`[data-test="${name}"]`).element.getBoundingClientRect());
    if (width === DESKTOP) expect(generated!.top).toBe(empty!.top);
    expect(Math.max(generated!.left - empty!.right, generated!.top - empty!.bottom)).toBeGreaterThan(0);
  });

  it('moves focus to the button that makes a first plan when no plan is left', async () => {
    const w = await renderList([FIRST]);
    await deleteWithKeyboard(w, FIRST.name);
    await expect.element(page.getByRole('button', { name: 'Tạo lộ trình trống' })).toHaveFocus();
  });

  it('moves focus to the page heading when no plan is left and a new one cannot be made', async () => {
    const w = await renderList([FIRST], { onboarded: onboarding({ program: null, cohort: null }) });
    await deleteWithKeyboard(w, FIRST.name);
    await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
  });
});
