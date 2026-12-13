import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { onboarding } from '../onboarding/testing/fixtures.js';
import '../styles.css';
import { textContrast } from '../testing/contrast.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import type { PlanIssues, PlanListItem, PlanTerm } from './api.js';
import { CORE_GROUP, course, CURRICULUM, ELECTIVE_GROUP, issue, listItem, OTHER_ID, plan, PLAN_ID, report, summary } from './testing/fixtures.js';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 800;
const TEXT_CONTRAST_MIN = 4.5;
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
      { id: CORE_GROUP, name: 'Kiến thức Computer Science (A): bắt buộc', kind: 'compulsory', requiredCredits: 11, credits: 11, remainingCredits: 0, met: true },
      { id: ELECTIVE_GROUP, name: 'Tự chọn Computer Science (C)', kind: 'elective', requiredCredits: 4, credits: 0, remainingCredits: 4, met: false },
    ],
    combinedMinimums: [],
    totalRequired: 20,
    totalCredits: 11,
    totalRemaining: 9,
    graduation: 'not_yet',
  },
});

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

  async function render(width: number, audit: unknown = NO_AUDIT) {
    await page.viewport(width, HEIGHT);
    mockApi({
      [`GET /plans/${PLAN_ID}`]: plan(SAVED),
      [`GET /plans/${PLAN_ID}/issues`]: REPORT,
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/transcript': { rows: [] },
      'GET /plans': { plans: [summary(), summary({ id: OTHER_ID, name: 'Kế hoạch so sánh tải học kỳ' })] },
      'GET /users/me/audit': audit,
    });
    const app = await setup(`/plans/${PLAN_ID}`);
    wrapper = mount(RouterView, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
    await vi.waitFor(() => expect(wrapper!.find('[data-test="estimate"]').exists()).toBe(true));
    return wrapper;
  }

  const box = (el: Element) => el.getBoundingClientRect();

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

  async function renderList(plans: PlanListItem[], options: Parameters<typeof setup>[1] = {}) {
    mockApi({ 'GET /plans': { plans }, ...Object.fromEntries(plans.map((p) => [`DELETE /plans/${p.id}`, status(204)])) });
    const app = await setup('/plans/all', options);
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.findAll('[data-test="plan"]').length).toBe(plans.length);
    return wrapper;
  }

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
