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
    wrapper = mount(ToastHost, { attachTo: document.body, global: { plugins: [pinia] } });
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

      for (const selector of [`${estimate} small`, '[data-test="strip-group"] .num', '[data-test="load"]', '[data-test="coverage"] summary']) {
        expect(w.findAll(selector).length).toBeGreaterThan(0);
        for (const text of w.findAll(selector)) expect(textContrast(text.element), text.text()).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      }
    } finally {
      answer(Response.json({ ...plan(SAVED), check: REPORT }));
      delete document.documentElement.dataset.theme;
    }
  });

  const curriculumShown = (w: VueWrapper) => w.find('.tray-head .chip').exists();

  async function renderWithCheckHeld(width: number) {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let answer!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => (answer = resolve));
    let asked = 0;
    const w = await mountEditor(width, { [`GET /plans/${PLAN_ID}/issues`]: () => (asked++ === 0 ? new Response(null, { status: 503 }) : pending) });
    await vi.waitFor(() => expect(w.find('[data-test="issues-failed"]').exists()).toBe(true));
    await vi.waitFor(() => expect(curriculumShown(w)).toBe(true));
    await w.get('[data-test="issues-failed"] button').trigger('click');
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

  it.each([PHONE, DESKTOP])('keeps the full tray course name above its group and inside the card with wider spacing at %i px', async (width) => {
    const longName = 'Xác suất thống kê ứng dụng dành cho kỹ sư và nhà khoa học trong nghiên cứu thực nghiệm';
    const [core, ...otherGroups] = CURRICULUM.requirementGroups;
    const longCourse = curriculumCourse('ZZ999', longName);
    const curriculum = { ...CURRICULUM, requirementGroups: [{ ...core!, courses: [...core!.courses, longCourse] }, ...otherGroups] };
    const spacing = applyTextSpacing();
    try {
      const w = await mountEditor(width, { 'GET /programs/APCS/curricula/2024': curriculum });
      const tileSelector = '[data-test="pool-ZZ999"]';
      await expect.poll(() => w.find(tileSelector).exists()).toBe(true);
      const tile = w.get(tileSelector);
      const name = tile.get<HTMLElement>('.nm').element;
      expect(name.textContent).toBe(longName);
      expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight);
      expect(box(name).bottom).toBeLessThanOrEqual(box(tile.get('.sub').element).top);
      expect(box(tile.get('.sub').element).bottom).toBeLessThanOrEqual(box(tile.element).bottom);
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
    await expect.poll(() => w.find('[data-test="pool-ZZ910"]').exists()).toBe(true);
    const tile = w.get('[data-test="pool-ZZ910"]');
    const list = tile.element.parentElement!;
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    expect(box(tile.get('.nm').element).bottom).toBeLessThanOrEqual(box(tile.get('.sub').element).top);
    expect(box(tile.get('.sub').element).bottom).toBeLessThanOrEqual(box(tile.element).bottom);
    expect(box(tile.get('.sub').element).height).toBeGreaterThanOrEqual(parseFloat(getComputedStyle(tile.get('.sub').element).fontSize));
  });

  it.each([PHONE, DESKTOP])('renders the plan editor and status strip at %i px with no sideways scroll', async (width) => {
    const w = await render(width);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    expect(w.get('h1').text()).toBe('Kế hoạch thử');
    expect(w.find('[data-test="status-strip"]').exists()).toBe(true);
    expect(w.get('[data-test="save-state"]').text()).toBe('Đã lưu');
    expect(w.findAll('[data-test="strip-group"]')).toHaveLength(2);
    expect(w.find('[data-test="tile-ZZ102"]').exists()).toBe(true);
    expect(w.find('[data-test="issues-panel"]').exists()).toBe(true);
  });

  it.each([PHONE, DESKTOP])('shows a long source of an issue whole and inside its card at %i px (#748)', async (width) => {
    const cited = issue({ code: 'not_directly_after', kind: 'violation', term: { year: 2026, number: 2 }, position: 0, courseCode: 'ZZ201', missingCourseCodes: ['ZZ101'], citation: LONG_CITATION });
    const w = await mountEditor(width, { [`GET /plans/${PLAN_ID}/issues`]: { ...REPORT, issues: [cited] } });
    await vi.waitFor(() => expect(w.find('[data-test="citation"]').exists()).toBe(true));
    const source = w.get('[data-test="citation"]').element;
    expect(source.textContent).toBe(LONG_CITATION);
    expect(source.scrollWidth).toBeLessThanOrEqual(source.clientWidth);
    expect(box(source).right).toBeLessThanOrEqual(box(source.closest('.vfoot')!).right + PIXEL_TOLERANCE);
  });

  it('lays out the status strip in three columns on desktop and stacks it on a phone', async () => {
    const desk = await render(DESKTOP);
    const deskEst = box(desk.get('[data-test="estimate"]').element);
    const deskCov = box(desk.get('[data-test="strip-coverage"]').element);
    const deskSave = box(desk.get('[data-test="save-state"]').element);
    expect(deskCov.left).toBeGreaterThanOrEqual(deskEst.right);
    expect(deskSave.left).toBeGreaterThanOrEqual(deskCov.right);
    desk.unmount();

    const phone = await render(PHONE);
    const phoneEst = box(phone.get('[data-test="estimate"]').element);
    const phoneCov = box(phone.get('[data-test="strip-coverage"]').element);
    const phoneSave = box(phone.get('[data-test="save-state"]').element);
    expect(phoneCov.top).toBeGreaterThanOrEqual(phoneEst.bottom);
    expect(phoneSave.top).toBeGreaterThanOrEqual(phoneCov.bottom);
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
    expect(w.findAll('[data-test="strip-placeholder"] li')).toHaveLength(CURRICULUM.requirementGroups.length);
    answer(new Response(null, { status: 503 }));
    await vi.waitFor(() => expect(w.find('[data-test="issues-failed"]').exists()).toBe(true));
    expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(false);
    expect(w.find('[data-test="estimate"]').exists()).toBe(false);
    expect(w.find('[data-test="strip-coverage"]').exists()).toBe(false);
  });

  it.each(['light', 'dark'])('keeps the "taken before" note of a tile at 4.5:1 or more in the %s theme, also while another tile of its row is lifted', async (theme) => {
    document.documentElement.dataset.theme = theme;
    try {
      const w = await render(DESKTOP, TAKEN_BEFORE);
      await vi.waitFor(() => expect(w.find('[data-test="tile-ZZ101"] [data-test="tile-taken"]').exists()).toBe(true));
      const note = () => host.querySelector('[data-test="tile-ZZ101"] [data-test="tile-taken"]')!;
      expect(textContrast(note())).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
      const row = note().closest('.trow')!;
      const faded = new Promise((resolve) => row.addEventListener('transitionend', (e) => (e as TransitionEvent).propertyName === 'opacity' && resolve(null)));
      host.querySelector<HTMLElement>('[data-test="tile-ZZ102"]')!.focus();
      await userEvent.keyboard(' ');
      await vi.waitFor(() => expect(row.classList.contains('home')).toBe(true));
      await faded;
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
    await expect.element(page.getByRole('button', { name: 'Giữ lại' })).toHaveFocus();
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

  it('moves focus to "New plan" when no plan is left', async () => {
    const w = await renderList([FIRST]);
    await deleteWithKeyboard(w, FIRST.name);
    await expect.element(page.getByRole('button', { name: 'Kế hoạch mới' })).toHaveFocus();
  });

  it('moves focus to the page heading when no plan is left and a new one cannot be made', async () => {
    const w = await renderList([FIRST], { onboarded: onboarding({ program: null, cohort: null }) });
    await deleteWithKeyboard(w, FIRST.name);
    await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
  });
});
