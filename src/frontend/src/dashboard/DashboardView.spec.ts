import { type DOMWrapper, flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { useLocale } from '../locale.js';
import { list, TERM } from '../notifications/testing/fixtures.js';
import type { Onboarding } from '../onboarding/api.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { rememberLastPlan } from '../plans/last-plan.js';
import type { Plan, PlanIssues } from '../plans/api.js';
import { mockApi, pathOf, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import type { DegreeAudit, TermAttempt } from '../audit/api.js';
import DashboardView from './DashboardView.vue';
import { COMBINED, degreeAudit, GROUP_A, GROUP_C, GROUP_MATH } from '../audit/testing/fixtures.js';
import { AUDIT_MESSAGES } from '../audit/messages.js';

const PLAN_ID = '00000000-0000-4000-8000-0000000000c1';

let wrapper: VueWrapper | undefined;

const PAST_TOWARD_TOTAL = 4;
const PAST_REMAINING = 16;

const attempt = (code: string, overrides: Partial<TermAttempt>): TermAttempt => ({
  code,
  name: `Học phần thử ${code}`,
  credits: 4,
  result: 'graded',
  grade: null,
  passed: true,
  inProgress: false,
  requirementGroupId: GROUP_A,
  ...overrides,
});

function dashboardAudit(): DegreeAudit {
  const base = degreeAudit();
  const first = base.terms[0]!;
  return degreeAudit({
    terms: [
      { ...first, credits: 13, failedCourseCodes: ['ZZ202'], cumulativeTowardTotal: PAST_TOWARD_TOTAL, cumulativeRemaining: PAST_REMAINING, attempts: [...first.attempts, attempt('ZZ202', { grade: 4.5, passed: false })] },
      {
        ...first,
        term: { year: 2026, number: 1 },
        average: null,
        accumulatedAverage: null,
        cumulativeAccumulatedAverage: null,
        cumulativeAccumulatedAverageChange: null,
        failedCourseCodes: [],
        inProgressCourseCodes: ['ZZ414'],
        capViolations: [],
        attempts: [attempt('ZZ414', { result: 'in_progress', passed: false, inProgress: true, requirementGroupId: GROUP_C })],
      },
    ],
  });
}

const answerAudit = (live: unknown) => (init: RequestInit | undefined, url: string) => (typeof live === 'function' ? live(init, url) : Response.json(live));

const plan: Plan = {
  id: PLAN_ID,
  name: 'Lộ trình thử',
  curriculum: { id: '00000000-0000-4000-8000-0000000000d1', code: 'APCS2024', programCode: 'APCS', cohortYear: 2024 },
  createdAt: '2026-09-01T00:00:00.000Z',
  updatedAt: '2026-09-02T00:00:00.000Z',
  terms: [{ term: { year: 2027, number: 1 }, placements: [{ kind: 'course', courseCode: 'ZZ202' }, { kind: 'slot', requirementGroupId: GROUP_C, credits: 4 }] }],
};

const issues = (violations: number): PlanIssues => ({
  planId: PLAN_ID,
  trainingType: 'advanced',
  terms: [],
  issues: Array.from({ length: violations }, () => ({
    code: 'not_offered',
    kind: 'violation',
    term: { year: 2027, number: 1 },
    position: 0,
    courseCode: 'ZZ202',
    requirementGroupId: null,
    combinedMinimumId: null,
    missingCourseCodes: [],
    offeredTermNumbers: [2],
    credits: null,
    limit: null,
    requiredTerm: null,
    afterCourseCode: null,
    citation: 'QĐ 1175/QĐ-KHTN Điều 7.2',
    message: 'Synthetic issue',
  })) as PlanIssues['issues'],
  coverage: {} as PlanIssues['coverage'],
});

const unread = {
  id: '00000000-0000-4000-8000-0000000000e1',
  kind: 'transcript_changed',
  createdAt: '2026-11-01T00:00:00.000Z',
  readAt: null,
  event: null,
  links: ['audit'],
};

function routes(audit: unknown, extra: Record<string, unknown> = {}) {
  return {
    'GET /users/me/audit': answerAudit(audit),
    'GET /plans': { plans: [{ ...plan, preview: { termCount: 1, courseCount: 1, slotCount: 1, firstTerm: null, lastTerm: null } }] },
    [`GET /plans/${PLAN_ID}`]: plan,
    [`GET /plans/${PLAN_ID}/issues`]: issues(2),
    'GET /notifications': { notifications: [unread], nextBefore: null },
    'GET /academic-calendar': { events: [{ kind: 'term_end', academicYear: 2028, term: 2, endsOn: '2029-06-20' }] },
    ...extra,
  };
}

const TARGET_2028: Onboarding = onboarding({ targetGraduationTerm: { year: 2028, number: 2 } });

async function render(audit: unknown = dashboardAudit(), extra: Record<string, unknown> = {}, onboarded: Onboarding = TARGET_2028) {
  const fetch = mockApi(routes(audit, extra));
  const app = await setup('/dashboard', { onboarded });
  wrapper = mount(DashboardView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch, ...app };
}

const text = (w: VueWrapper, test: string) => w.get(`[data-test="${test}"]`).text();

describe('DashboardView (F3, UC-03)', () => {
  it('gives each figure PERF-01 times its own selector, and marks the load as busy', async () => {
    mockApi(routes(dashboardAudit()));
    const app = await setup('/dashboard', { onboarded: TARGET_2028 });
    wrapper = mount(DashboardView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    expect(wrapper.get('.load-swap').attributes('aria-busy')).toBe('true');
    await flushPromises();
    const w = wrapper;
    expect(w.find('[aria-busy="true"]').exists()).toBe(false);
    expect(text(w, 'who')).toBe(user().displayName);
    expect(text(w, 'credits-toward-total')).toBe('8');
    expect(text(w, 'credits-remaining')).toBe('còn 12');
    expect(text(w, 'credits-in-progress')).toBe('4 TC đang học');
    expect(text(w, 'gpa-accumulated-average')).toBe('8,00/10');
    const groups = w.findAll('[data-test="group"]');
    expect(groups.length).toBeGreaterThan(0);
    for (const g of groups) {
      expect(g.attributes('data-group')).toBeTruthy();
      expect(g.get('[data-test="group-credits"]').text()).not.toBe('');
    }
  });

  it('shows the class and student ID the student saved in Settings beside the name, as the prototype does', async () => {
    const { w } = await render();
    useAuth().user = user({ studentId: '99999001', className: '24CTT0' });
    await flushPromises();
    expect(w.findAll('[data-test="who"] > span:not(.sep)').map((s) => s.text())).toEqual([user().displayName, '24CTT0', '99999001']);
    useAuth().user = user({ studentId: null, className: '24CTT0' });
    await flushPromises();
    expect(w.findAll('[data-test="who"] > span:not(.sep)').map((s) => s.text())).toEqual([user().displayName, '24CTT0']);
  });

  it('shows one row per group, and the combined minimum once, under the groups it spans', async () => {
    const { w } = await render();
    const rows = Object.fromEntries(w.findAll('[data-test="group"]').map((g) => [g.attributes('data-group'), g]));
    expect(Object.keys(rows).sort()).toEqual([GROUP_A, GROUP_C, GROUP_MATH].sort());
    expect(rows[GROUP_A]!.get('[data-test="group-credits"]').text()).toBe('4/8');
    expect(rows[GROUP_MATH]!.get('[data-test="group-credits"]').text()).toBe('4/4');
    expect(rows[GROUP_C]!.get('[data-test="group-credits"]').text()).toBe('0 TC');
    const together = w.get('[data-test="together"]');
    expect(together.attributes('data-group')).toBe(COMBINED);
    expect(together.get('[data-test="group-credits"]').text()).toBe('0/12');
    expect(together.element.parentElement).toBe(rows[GROUP_C]!.element.parentElement);
    expect(rows[GROUP_A]!.text()).not.toContain('Chưa đạt');
    expect(rows[GROUP_A]!.findAll('[data-test="band"]').find((band: DOMWrapper<Element>) => band.find('.retake').exists())!.text()).toContain('Học kỳ 1, 2027–28');
    expect(rows[GROUP_A]!.get('.retake').text()).toBe('Học lại');
    expect(rows[GROUP_C]!.text()).toContain('Môn tự chọn, chưa chọn');
    expect(rows[GROUP_C]!.text()).toContain('ZZ414');
  });

  it('opens a group spoiler and keeps it open', async () => {
    const { w } = await render();
    const g = w.get(`[data-group="${GROUP_A}"]`);
    (g.element as HTMLDetailsElement).open = true;
    await g.trigger('toggle');
    expect((w.get(`[data-group="${GROUP_A}"]`).element as HTMLDetailsElement).open).toBe(true);
  });

  it('focuses a group in the donut and the list when an arc is hovered, with a tooltip', async () => {
    const { w } = await render();
    const arc = w.get(`.arc[data-g="${GROUP_A}"] path`);
    await arc.trigger('pointermove');
    expect(w.get('[data-test="donut"]').classes()).toContain('focus');
    expect(w.get(`.arc[data-g="${GROUP_A}"]`).classes()).toContain('on');
    expect(w.get(`.db-g[data-g="${GROUP_A}"]`).classes()).toContain('on');
    const tip = document.querySelector('.db-tip')!;
    expect(tip.classList.contains('show')).toBe(true);
    expect(tip.textContent).toContain('Kiến thức Computer Science (A): bắt buộc');
    expect(tip.textContent).toContain('4 TC');
    await w.get('[data-test="donut"]').trigger('pointerleave');
    await vi.waitFor(() => expect(w.get('[data-test="donut"]').classes()).not.toContain('focus'));
    expect(document.querySelector('.db-tip')).toBeNull();
  });

  it('names each term link with the label it shows, the current term marker included, so a speech user can say it', async () => {
    const { w } = await render();
    const links = w.findAll('[data-test="terms"] .db-term:not(.grad)');
    expect(links.map((link) => link.classes('now'))).toContain(true);
    for (const link of links) {
      expect(link.attributes('aria-label')).toBeUndefined();
      expect(link.text()).toContain(`${link.get('.lb').text()} ${link.get('.amount').text()}`);
    }
  });

  it('steps back to a past term and shows the audit as of that term, then returns with the arrow key', async () => {
    const { w, fetch } = await render();
    expect(text(w, 'term-label')).toBe('HK1 26–27 · nay');
    expect(w.get('#db-term-title').text()).toBe('Học kỳ 1, 2026–27');
    expect(w.get('[data-test="next-term"]').attributes('disabled')).toBeDefined();
    await w.get('[data-test="previous-term"]').trigger('click');
    expect(w.get('.dashboard-page').classes()).toContain('db-past');
    expect(text(w, 'term-label')).toBe('HK1 24–25');
    expect(w.get('#db-term-title').text()).toBe('Học kỳ 1, 2024–25');
    expect(text(w, 'term-gpa')).toBe('ĐTB học kỳ7,75/10Năm thứ 1');
    expect(text(w, 'gpa-accumulated-average')).toBe('8,00/10');
    expect(text(w, 'attention')).toContain('Cần chú ý');
    expect(text(w, 'term-card')).toContain('4,5');
    expect(text(w, 'credits-toward-total')).toBe(String(PAST_TOWARD_TOTAL));
    expect(text(w, 'credits-remaining')).toBe(`còn ${PAST_REMAINING}`);
    expect(fetch.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('asOfYear'))).toEqual([]);
    await w.get('[data-test="terms"] button').trigger('keydown', { key: 'ArrowRight' });
    expect(w.get('.dashboard-page').classes()).toContain('db-past');
    await w.get('[data-test="term-label"]').trigger('keydown', { key: 'ArrowRight' });
    expect(w.get('.dashboard-page').classes()).not.toContain('db-past');
    expect(text(w, 'term-label')).toBe('HK1 26–27 · nay');
  });

  it('loads one audit for a record of several terms and asks for no other while stepping back through them', async () => {
    const audit = dashboardAudit();
    const [first, live] = audit.terms;
    const past = [1, 2, 3].map((number) => ({ ...first!, term: { year: 2025, number: number as 1 | 2 | 3 }, attempts: [] }));
    const { w, fetch } = await render({ ...audit, terms: [first!, ...past, live!] });
    const auditCalls = () => fetch.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('/users/me/audit'));
    expect(auditCalls()).toHaveLength(1);
    for (let step = 0; step < past.length + 1; step++) await w.get('[data-test="previous-term"]').trigger('click');
    await flushPromises();
    expect(text(w, 'term-label')).toBe('HK1 24–25');
    expect(text(w, 'credits-toward-total')).toBe(String(PAST_TOWARD_TOTAL));
    expect(auditCalls()).toEqual([expect.not.stringContaining('asOfYear')]);
  });

  it('gives one term the same credits in the picker, in its card and in the strip', async () => {
    const audit = dashboardAudit();
    const [past, live] = audit.terms;
    const { w } = await render({ ...audit, terms: [{ ...past!, credits: 13, passedCredits: 9 }, live!] });
    await w.get('[data-test="term-label"]').trigger('click');
    await flushPromises();
    const inPicker = w.findAll('[role="option"]')[1]!;
    expect(inPicker.text()).toContain('13 TC');
    expect(w.get('[data-test="terms"] .amount').text()).toBe('13 TC');
    await inPicker.trigger('click');
    expect(w.get('[data-test="term-card"] .meta').text()).toContain('13 tín chỉ');
  });

  it('moves through the term picker with the arrow keys and changes the term only on a choice', async () => {
    const { w } = await render();
    await w.get('[data-test="term-label"]').trigger('click');
    await flushPromises();
    const options = w.findAll('[role="option"]');
    expect(options.map((o) => o.get('b').text())).toEqual(['HK1 26–27', 'HK1 24–25']);
    expect(options[0]!.attributes('aria-selected')).toBe('true');
    expect(options[1]!.text()).toContain('13 TC');
    expect(document.activeElement).toBe(options[0]!.element);
    await options[0]!.trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement).toBe(options[1]!.element);
    expect(w.get('.dashboard-page').classes()).not.toContain('db-past');
    await options[1]!.trigger('keydown', { key: 'Escape' });
    expect(w.find('[role="option"]').exists()).toBe(false);
    expect(document.activeElement).toBe(w.get('[data-test="term-label"]').element);
    await w.get('[data-test="term-label"]').trigger('click');
    await flushPromises();
    await w.findAll('[role="option"]')[1]!.trigger('click');
    expect(text(w, 'term-label')).toBe('HK1 24–25');
    expect(w.get('[data-test="back-to-now"]').attributes('disabled')).toBeUndefined();
  });

  it('changes the term on a click in the GPA line or the strip, never under the pointer, where it only names the figures', async () => {
    const audit = dashboardAudit();
    const [first, live] = audit.terms;
    const later = [2, 3].map((number) => ({ ...first!, term: { year: 2024, number: number as 2 | 3 } }));
    const { w } = await render({ ...audit, terms: [first!, ...later, live!] });
    const past = () => w.get('.dashboard-page').classes().includes('db-past');
    for (const target of [w.get('.db-spark [data-point="0"]'), w.get('[data-term="0"]')]) {
      await target.trigger('mouseover');
      await target.trigger('pointerover');
      await target.trigger('mouseenter');
      expect(past()).toBe(false);
      await target.trigger('click');
      expect(past()).toBe(true);
      expect(text(w, 'term-label')).toBe('HK1 24–25');
      await w.get('[data-test="back-to-now"]').trigger('click');
      expect(past()).toBe(false);
    }
    expect(w.get('[data-term="0"]').attributes('title')!.split('\n')[0]).toBe('HK1 24–25 · ĐTB 7,75 · 13 TC');
    expect(w.get('.db-spark [data-point="0"]').attributes('title')).toBe('HK1 24–25 · 8,00');
  });

  it('keeps the same regions, keys and tiles for every term', async () => {
    const { w } = await render();
    const regions = () => ({
      sections: w.findAll('section').map((section) => section.attributes('data-test') ?? section.classes().join('.')),
      tiles: w.findAll('.db-stat').length,
      keys: w.findAll('.db-legend span, .db-terms-key span').map((key) => key.text()),
    });
    const now = regions();
    await w.get('[data-test="previous-term"]').trigger('click');
    expect(regions()).toEqual(now);
    expect(now.keys).toEqual(['Đã đạt', 'Đang học', 'Còn lại', 'Đã đạt', 'Chưa đạt', 'Đang học', 'Dự kiến', 'Ngoài chương trình']);
  });

  it('opens the details of a course from its row in a group', async () => {
    const { w } = await render();
    expect(w.get('dialog').attributes('open')).toBeUndefined();
    await w.findAll(`[data-group="${GROUP_A}"] .open-course`)[0]!.trigger('click');
    await flushPromises();
    expect(text(w, 'course-detail')).toContain('Tín chỉ');
  });

  it('lists what needs attention: plan violations, the language standard, unchosen electives and unread notifications', async () => {
    const { w } = await render();
    const items = w.findAll('[data-test="attention"] a');
    expect(items.map((a) => a.get('b').text())).toEqual([
      'Sửa lỗi trong lộ trình',
      'Kiểm tra chứng chỉ ngoại ngữ',
      'Chọn môn tự chọn',
      expect.any(String),
    ]);
    expect(items.map((a) => a.find('.chip').exists() ? a.get('.chip').text() : null)).toEqual(['2 lỗi', null, '4 TC', null]);
    expect(items[0]!.attributes('href')).toBe(`/plans/${PLAN_ID}`);
    expect(items[1]!.attributes('href')).toBe('/audit#graduation');
    expect(items[3]!.attributes('href')).toBe('/audit');
  });

  it('puts a failed course the plan does not hold first, with its grade and a way to plan it', async () => {
    const { w } = await render(dashboardAudit(), { [`GET /plans/${PLAN_ID}`]: { ...plan, terms: [] } });
    const first = w.get('[data-test="attention"] a');
    expect([first.get('b').text(), first.get('.outcome').text(), first.find('.outcome.failed .icon').exists(), first.attributes('href')]).toEqual(['Học phần thử ZZ202', 'Chưa đạt 4,5', true, `/plans/${PLAN_ID}`]);
  });

  it('leads a student without a transcript to the one first task, with nothing else on the page', async () => {
    const { w } = await render({ ...dashboardAudit(), terms: [] });
    const links = w.findAll('a, button').map((control) => control.attributes('href') ?? control.text());
    expect(links).toEqual(['/transcript']);
    expect(w.find('[data-test="group"]').exists()).toBe(false);
  });

  it('lists the compulsory courses missing from the plan, with one button to add them', async () => {
    const { w } = await render(dashboardAudit(), { [`GET /plans/${PLAN_ID}`]: { ...plan, terms: [] } });
    const group = w.get(`[data-group="${GROUP_A}"]`);
    expect(group.get('[data-test="add-to-plan"]').attributes('href')).toBe(`/plans/${PLAN_ID}`);
    expect(group.findAll('thead th').map((column) => column.text())).toEqual(['Môn học', 'Mã', 'Tín chỉ', 'Điểm']);
    const missing = group.findAll('[data-test="band"]').find((band) => band.text().startsWith('Chưa có trong lộ trình'))!;
    expect(missing.get('.band').findAll('th, td').map((cell) => cell.text())).toEqual(['Chưa có trong lộ trìnhXếp vào lộ trình', '4', '']);
    expect(missing.find('.band [data-test="add-to-plan"]').exists()).toBe(true);
  });

  it('draws the GPA line only from three terms on', async () => {
    const { w } = await render();
    expect(w.find('.db-spark').exists()).toBe(false);
  });

  it('reads the graduation target from the onboarding answers the session already has, without asking for them again', async () => {
    const { w, fetch } = await render();
    expect(text(w, 'target-graduation')).toContain('HK2 2028–29');
    expect(fetch.mock.calls.map(pathOf)).not.toContain('/users/me/onboarding');
  });

  it('asks for the plan the student opened last while the plan list is still out, and shows it once the list has it', async () => {
    rememberLastPlan(PLAN_ID);
    let answerList!: (response: Response) => void;
    const list = new Promise<Response>((resolve) => (answerList = resolve));
    const { w, fetch } = await render(dashboardAudit(), { 'GET /plans': () => list });
    expect(fetch.mock.calls.map(pathOf)).toEqual(expect.arrayContaining([`/plans/${PLAN_ID}`, `/plans/${PLAN_ID}/issues`]));
    expect(text(w, 'attention')).not.toContain('Sửa lỗi trong lộ trình');

    answerList(Response.json({ plans: [{ ...plan, preview: { termCount: 1, courseCount: 1, slotCount: 1, firstTerm: null, lastTerm: null } }] }));
    await flushPromises();
    expect(text(w, 'attention')).toContain('Sửa lỗi trong lộ trình2 lỗi');
    expect(fetch.mock.calls.map(pathOf).filter((path) => path.startsWith(`/plans/${PLAN_ID}`))).toHaveLength(2);
  });

  it('shows the newest plan when the plan opened last is no longer in the list', async () => {
    const GONE_ID = '00000000-0000-4000-8000-0000000000c9';
    rememberLastPlan(GONE_ID);
    const { w, fetch } = await render(dashboardAudit(), { [`GET /plans/${GONE_ID}`]: status(404), [`GET /plans/${GONE_ID}/issues`]: status(404) });
    expect(w.get('[data-test="attention"] a').attributes('href')).toBe(`/plans/${PLAN_ID}`);
    expect(fetch.mock.calls.map(pathOf)).toEqual(expect.arrayContaining([`/plans/${GONE_ID}`, `/plans/${GONE_ID}/issues`]));
  });

  it('has no conduct score, which the school does not share (Lâm 1A), and asks the student to check the certificate the app does not know', async () => {
    const { w } = await render();
    expect(w.find('[data-test="conduct"]').exists()).toBe(false);
    expect(w.text()).not.toContain('Điểm rèn luyện');
    await w.get('[data-test="previous-term"]').trigger('click');
    await flushPromises();
    expect(text(w, 'attention')).not.toContain('Điểm rèn luyện');
    await w.get('[data-test="next-term"]').trigger('click');
    useLocale().set('en');
    await flushPromises();
    expect(text(w, 'attention')).toContain('Check your language certificate');
  });

  it('shows the onboarding graduation target and its calendar end month', async () => {
    const { w } = await render();
    expect(text(w, 'target-graduation')).toBe('Mục tiêu tốt nghiệpHK2 2028–2906/2029');
    useLocale().set('en');
    await flushPromises();
    expect(text(w, 'target-graduation')).toBe('Target graduationT2 2028–2906/2029');
    expect(text(w, 'credits-remaining')).toBe('12 left');
  });

  it.each([
    ['advanced', 'Mục tiêu tốt nghiệpHK3 2028–29', 'Target graduationT3 2028–29', 'Học kỳ 3, 2028–29'],
    ['standard', 'Mục tiêu tốt nghiệpHè 2028–29', 'Target graduationSummer 2028–29', 'Học kỳ hè, 2028–29'],
  ] as const)('names a term 3 target by the term kind of a %s program (#425)', async (trainingType, vi, en, title) => {
    const { w } = await render({ ...dashboardAudit(), trainingType }, {}, onboarding({ targetGraduationTerm: { year: 2028, number: 3 } }));
    expect(text(w, 'target-graduation')).toBe(vi);
    expect(w.get('[data-test="target-graduation"]').attributes('title')).toBe(title);
    useLocale().set('en');
    await flushPromises();
    expect(text(w, 'target-graduation')).toBe(en);
  });

  it('hides the graduation target when onboarding has no target even if a plan exists', async () => {
    const { w } = await render(dashboardAudit(), {}, onboarding({ targetGraduationTerm: null }));
    expect(w.find('[data-test="target-graduation"]').exists()).toBe(false);
    expect(text(w, 'gpa-accumulated-average')).toBe('8,00/10');
  });

  it('shows the live cumulative GPA and graded courses alongside courses in progress', async () => {
    const audit = dashboardAudit();
    const past = audit.terms[0]!;
    const live = audit.terms[1]!;
    const graded = attempt('ZZ420', { grade: 9 });
    const { w } = await render({
      ...audit,
      credits: { ...audit.credits, inProgressTowardTotal: 2 },
      gpa: { ...audit.gpa, accumulatedAverage: 8.5 },
      terms: [past, { ...live, attempts: [...live.attempts, graded] }],
    });
    expect(text(w, 'gpa-accumulated-average')).toBe('8,50/10');
    expect(w.get('[data-test="term-card"] .meta').text()).toBe(text(w, 'credits-in-progress'));
    expect(text(w, 'credits-in-progress')).toBe('2 TC đang học');
    expect(text(w, 'term-card')).toMatch(/ZZ420.*9,0/);
    expect(w.get('[data-test="terms"] .now').findAll('[data-code="ZZ420"]')).toHaveLength(graded.credits);
  });

  it('shows unknown remaining credits without calculating them in the dashboard', async () => {
    const audit = dashboardAudit();
    const { w } = await render({
      ...audit,
      credits: { ...audit.credits, remaining: null },
      groups: audit.groups.map((group) => group.id === GROUP_A ? { ...group, remainingCredits: null } : group),
    });
    expect(w.find('[data-test="credits-remaining"]').exists()).toBe(false);
    expect(w.get(`[data-group="${GROUP_A}"]  [role="progressbar"]`).attributes('aria-valuetext')).toContain('còn lại —');
    const arc = w.get(`.arc[data-g="${GROUP_A}"] path`);
    await arc.trigger('pointermove');
    expect(document.querySelector('.db-tip')?.textContent).toContain('Còn lại—');
  });

  it('draws one cell per credit for each term, past, current and planned, then graduation', async () => {
    const { w } = await render();
    const terms = w.findAll('[data-test="terms"] .db-term');
    expect(terms.map((t) => t.get('.lb').text())).toEqual(['HK1 24–25', 'HK1 26–27 · nay', 'HK1 27–28', 'Tốt nghiệp']);
    expect(terms[0]!.findAll('.cells i')).toHaveLength(13);
    expect(terms[0]!.findAll('.cells i.fail')).toHaveLength(4);
    expect(terms[1]!.findAll('.cells i.cur')).toHaveLength(4);
    expect(terms[2]!.findAll('.cells i.todo')).toHaveLength(8);
    expect(terms[1]!.classes()).toContain('now');
  });

  it('shows the GPA change in points since the term before the last term with grades', async () => {
    const audit = dashboardAudit();
    const first = audit.terms[0]!;
    const graded = { ...first, term: { year: 2025, number: 1 }, average: 9, cumulativeAccumulatedAverageChange: -0.12, attempts: [] };
    const { w } = await render({ ...audit, terms: [first, graded, audit.terms[1]!] });
    expect(text(w, 'gpa-change')).toBe('−0,12');
    expect(w.get('[data-test="gpa-change"]').attributes('title')).toContain('HK1 24–25');
  });

  it.each([
    ['vi', 'Ngày đầu học kỳ · 04/01/2027'],
    ['en', 'First day of the term · 4 Jan 2027'],
  ] as const)('says in %s which day a notification that needs attention is about', async (lang, title) => {
    useLocale().set(lang);
    const { w } = await render(dashboardAudit(), { 'GET /notifications': list([{ ...TERM, readAt: null }]) });
    expect(text(w, 'attention')).toContain(title);
  });

  it('still shows the audit figures when the plan, notifications and calendar cannot load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(dashboardAudit(), {
      'GET /plans': status(500),
      'GET /notifications': status(500),
      'GET /academic-calendar': status(500),
    });
    expect(text(w, 'credits-toward-total')).toBe('8');
    expect(w.findAll('[data-test="group"]')).toHaveLength(3);
    expect(text(w, 'target-graduation')).toBe('Mục tiêu tốt nghiệpHK2 2028–29');
  });

  it('counts up once per visit, not again on the next opening', async () => {
    sessionStorage.clear();
    const drawn = (w: VueWrapper) => w.get('[data-test="credits-toward-total"] .counting').attributes();
    const first = await render();
    expect(drawn(first.w)).toMatchObject({ 'data-shown': '0', 'data-settled': '8' });
    first.w.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
    const again = await render();
    expect(drawn(again.w)).toMatchObject({ 'data-shown': '8', 'data-settled': '8' });
  });

  it('switches to English', async () => {
    const { w } = await render();
    useLocale().set('en');
    await flushPromises();
    expect(w.get('h1').text()).toBe('Dashboard');
    expect(text(w, 'gpa-accumulated-average')).toBe('8.00/10');
    expect(text(w, 'term-label')).toBe('T1 26–27 · now');
    expect(w.get('.db-center').text()).toContain('/ 20 credits');
  });

  it('sends a student who has not finished onboarding there, with no error', async () => {
    const { w } = await render(status(409, { statusCode: 409, code: 'onboarding_required', message: 'Finish onboarding' }));
    const note = w.get('[data-test="onboarding-required"]');
    expect(note.get('a').attributes('href')).toBe('/onboarding');
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(w.find('[data-test="group"]').exists()).toBe(false);
  });

  it('says when there is no curriculum for the program and cohort', async () => {
    const { w } = await render(status(409, { statusCode: 409, code: 'curriculum_not_found', message: 'No curriculum' }));
    expect(w.get('[data-test="curriculum-not-found"]').get('a').attributes('href')).toBe('/settings');
  });

  it('shows an error with a retry when the audit cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w, fetch } = await render(status(500));
    expect(w.get('[role="alert"]').text()).toContain(AUDIT_MESSAGES.vi.loadFailed);
    fetch.mockImplementation(async (input) => Response.json(String(input).includes('/users/me/audit') ? dashboardAudit() : {}));
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(text(w, 'credits-toward-total')).toBe('8');
  });

  it('on a 401 signs the student out and shows no error of its own', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(status(401));
    expect(useAuth().signedIn).toBe(false);
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(w.find('[data-test="group"]').exists()).toBe(false);
  });
});
