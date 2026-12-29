import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadRouteLocation, RouterView } from 'vue-router';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { useAuth } from '../auth/store.js';
import { useLocale } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { WARM_ROUTES_TIMEOUT_MS, warmRoutes } from '../testing/routes.js';
import { chooseOption } from '../testing/select.js';
import { setup } from '../testing/signed-in.js';
import { statusRegions } from '../testing/status-region.js';
import type { Plan, PlanIssues, PlanTerm } from './api.js';
import { askForReducedMotion } from '../testing/motion.js';
import { tokenMs } from './flip.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { PLANNER_MESSAGES } from './messages.js';
import { FIRST_CHECK_WAIT_MS } from './session.js';
import { course, CURRICULUM, ELECTIVE_GROUP, issue, listItem, OTHER_ID, plan, PLAN_ID, report, summary } from './testing/fixtures.js';

const PLAN_TERM_CAP = 30;
const FIRST_OCTOBER_2026_IN_VIETNAM = new Date('2026-10-01T03:00:00Z');

const SAVED: PlanTerm[] = [{ term: { year: 2026, number: 1 }, placements: [course('ZZ101'), course('ZZ102')] }];

const REPORT: PlanIssues = report({
  terms: [{ term: { year: 2026, number: 1 }, kind: 'main', credits: 8, caps: { min: 10, max: 22 } }],
  issues: [
    issue({ code: 'load_below_minimum', kind: 'flag', term: { year: 2026, number: 1 }, credits: 8, limit: 10, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2.a' }),
    issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term: { year: 2026, number: 1 }, position: 0, courseCode: 'ZZ101' }),
    issue({ code: 'prerequisite_not_met', kind: 'violation', term: { year: 2026, number: 1 }, position: 1, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'], citation: 'QĐ 1175/QĐ-KHTN Điều 3.1.c' }),
    issue({ code: 'requirement_not_covered', kind: 'violation', requirementGroupId: 'g-elec', credits: 0, limit: 4, citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b' }),
  ],
  coverage: {
    groups: [{ id: 'g-elec', name: 'Tự chọn thử', nameEn: null, kind: 'elective', requiredCredits: 4, credits: 0, remainingCredits: 4, met: false }],
    combinedMinimums: [],
    totalRequired: 20,
    totalCredits: 8,
    totalRemaining: 12,
    graduation: 'not_yet',
  },
});

let wrapper: VueWrapper | undefined;

beforeAll(() => warmRoutes({ name: 'plan', params: { id: PLAN_ID } }), WARM_ROUTES_TIMEOUT_MS);

const savedPlan = (terms: PlanTerm[], check: PlanIssues, overrides: Partial<Plan> = {}) => ({ ...plan(terms, overrides), check });
let savedAnswer: (terms: PlanTerm[]) => Response = () => {
  throw new Error('render() sets the answer to a save');
};

interface Options {
  routes?: Record<string, unknown>;
  reports?: (PlanIssues | number)[];
  previews?: (terms: PlanTerm[]) => PlanIssues | number | Response;
}

async function render({ routes = {}, reports = [REPORT], previews = () => report() }: Options = {}) {
  const sent: PlanTerm[][] = [];
  const previewed: PlanTerm[][] = [];
  let previewRequests = 0;
  let checks = 0;
  const nextReport = () => reports[Math.min(checks++, reports.length - 1)]!;
  const respond = (report: PlanIssues | number, body: (report: PlanIssues) => object) =>
    typeof report === 'number' ? new Response(null, { status: report }) : Response.json(body(report));
  savedAnswer = (terms) => respond(nextReport(), (report) => savedPlan(terms, report));
  const fetch = mockApi({
    [`GET /plans/${PLAN_ID}`]: plan(SAVED),
    'GET /programs/APCS/curricula/2024': CURRICULUM,
    'GET /users/me/transcript': { rows: [{ courseCode: 'ZZ414', courseName: 'Học máy thử', credits: 4, result: 'graded', grade: 8, term: { year: 2025, number: 1 } }] },
    'GET /plans': { plans: [summary(), summary({ id: OTHER_ID, name: 'Kế hoạch khác' })] },
    'GET /users/me/audit': status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' }),
    [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
      const { terms } = sentBody(init) as { terms: PlanTerm[] };
      sent.push(terms);
      return savedAnswer(terms);
    },
    [`POST /plans/${PLAN_ID}/issues/drops`]: (init: RequestInit) => {
      const { terms, placement, targets } = sentBody(init) as { terms: PlanTerm[]; placement: PlanTerm['placements'][number]; targets: PlanTerm['term'][] };
      previewRequests++;
      const reports = [];
      for (const target of targets) {
        const same = (t: PlanTerm) => t.term.year === target.year && t.term.number === target.number;
        const board = terms.some(same) ? terms.map((t) => (same(t) ? { term: t.term, placements: [...t.placements, placement] } : t)) : [...terms, { term: target, placements: [placement] }];
        previewed.push(board);
        const answer = previews(board);
        if (answer instanceof Response) return answer;
        if (typeof answer === 'number') return new Response(null, { status: answer });
        reports.push({ term: target, issues: answer });
      }
      return Response.json({ reports });
    },
    [`GET /plans/${PLAN_ID}/issues`]: () => respond(nextReport(), (report) => report),
    ...routes,
  });
  const app = await setup(`/plans/${PLAN_ID}`);
  wrapper = mount(RouterView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch, sent, previewed, previewRequests: () => previewRequests, checks: () => checks, router: app.router };
}

function held() {
  const open: ((response: Response) => void)[] = [];
  return {
    respond: () => new Promise<Response>((resolve) => open.push(resolve)),
    answer(response: Response) {
      open.shift()!(response);
    },
  };
}

function failingFirst(then: () => Promise<Response>) {
  let asked = 0;
  return () => (asked++ === 0 ? Promise.resolve(new Response(null, { status: 503 })) : then());
}

const retryCheck = (w: VueWrapper) => w.get('[data-test="issues-failed"] button').trigger('click');

const rowCodes = (w: VueWrapper) =>
  w.findAll('.trow').map((row) => `${row.get('h3').text()}: ${row.findAll('.ptile .course-code').map((k) => k.text()).join(' ')}`.trim());
const row = (w: VueWrapper, key: string) => w.get(`[data-test="term-${key}"]`);
const tile = (w: VueWrapper, code: string) => w.get(`[data-test="tile-${code}"]`);

let under: Element | null = null;
Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => under });
const pointer = (type: string, x: number) => new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 300, button: 0 });
async function press(from: { element: Element }): Promise<void> {
  under = null;
  from.element.dispatchEvent(pointer('pointerdown', 10));
  await flushPromises();
}
async function hover(target: { element: Element } | null): Promise<void> {
  under = target?.element ?? null;
  window.dispatchEvent(pointer('pointermove', 60));
  await flushPromises();
}
async function release(): Promise<void> {
  window.dispatchEvent(pointer('pointerup', 60));
  await flushPromises();
}

describe('PlanEditorView (F5, UC-05)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.style.setProperty('--dur-spring', '640ms');
    document.documentElement.style.setProperty('--dur-medium', '360ms');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(FIRST_OCTOBER_2026_IN_VIETNAM);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.documentElement.removeAttribute('style');
  });

  it('draws a row per term from now to the target term, with the saved courses', async () => {
    const { w } = await render();
    expect(w.get('h1').text()).toBe('Kế hoạch thử');
    expect(rowCodes(w)).toEqual(['HK1 2026–2027: ZZ101 ZZ102', 'HK2 2026–2027:', 'HK3 2026–2027:', 'HK1 2027–2028:', 'HK2 2027–2028:']);
    expect(tile(w, 'ZZ102').text()).toContain('Cấu trúc thử');
    expect(tile(w, 'ZZ102').text()).toContain('4 tín chỉ');
    expect(w.get('[data-test="save-state"]').text()).toBe('Đã lưu');
  });

  it('offers to generate into this plan: first while it is empty, beside the courses once it has some, never while locked', async () => {
    localStorage.clear();
    const { w } = await render();
    const into = w.get('[data-test="generate-into"]');
    expect(into.classes()).not.toContain('primary');
    await w.get('[data-test="lock"]').trigger('click');
    expect(into.attributes('disabled')).toBeDefined();
    await w.get('[data-test="lock"]').trigger('click');
    for (const code of ['ZZ101', 'ZZ102']) await tile(w, code).get('[data-test="remove"]').trigger('click');
    await flushPromises();
    expect(into.classes()).toContain('primary');
    await into.trigger('click');
    await vi.waitFor(() => expect(w.vm.$router.currentRoute.value.fullPath).toBe(`/plans/new?plan=${PLAN_ID}`));
    await flushPromises();
  });

  it('labels each row with its dated week 1, so in May the current term 3 reads 18/05/2026, not June (#426)', async () => {
    vi.setSystemTime(new Date('2026-05-20T03:00:00Z'));
    const { w } = await render();
    expect(rowCodes(w)[0]).toBe('HK3 2025–2026:');
    expect(row(w, '2025-3').get('[data-test="when"]').text()).toBe('Từ 18/05/2026');
    expect(row(w, '2026-1').get('[data-test="when"]').text()).toBe('Từ 28/09/2026');
  });

  it('shows each issue on its course and term, with its citation, as the rule engine reported it', async () => {
    const { w } = await render();
    const zz102 = tile(w, 'ZZ102');
    expect(zz102.classes()).toContain('has-violation');
    expect(zz102.get('[data-test="tile-issue-violation"]').text()).toBe('Cần sửa: ZZ102 cần học xong ZZ101 ở một học kỳ trước. QĐ 1175/QĐ-KHTN Điều 3.1.c');
    const zz101 = tile(w, 'ZZ101');
    expect(zz101.classes()).not.toContain('has-violation');
    expect(zz101.get('[data-test="tile-issue-unknown"]').text()).toBe('Chưa có dữ liệu học kỳ mở môn');

    const term = row(w, '2026-1');
    expect(term.classes()).toContain('has-flag');
    expect(term.get('[data-test="load"]').text()).toBe('8 / 22 tín chỉ · từ 10 đến 22 tín chỉ');
    expect(term.get('[data-test="when"]').text()).toBe('Từ 28/09/2026');
    expect(term.get('[data-test="term-status"]').text()).toBe('Dưới mức tối thiểu');
    expect(term.get('[data-test="row-issue-flag"]').text()).toContain('8 tín chỉ, dưới mức tối thiểu 10 tín chỉ. Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường. QĐ 1175/QĐ-KHTN Điều 7.2.a');

    const panel = w.get('[data-test="issues-panel"]');
    expect(panel.find('[data-test="issue-counts"]').exists()).toBe(false);
    const [violations, flags] = panel.findAll('[data-test="issue-block"]');
    expect(flags!.get('h3').text()).toBe('Nên xem lại: Dưới mức tín chỉ tối thiểu');
    expect(flags!.get('[data-test="issue-fact"]').text()).toBe('8 / 10');
    expect(flags!.get('.line').attributes('title')).toContain('cần có văn bản chấp thuận của trường');
    const card = panel.get('[data-test="issue-violation"]');
    expect(panel.findAll('[data-test="issue-violation"]')).toHaveLength(1);
    expect(violations!.get('h3').text()).toBe('Cần sửa: Thiếu môn tiên quyết');
    expect(card.get('[data-test="issue-text"]').text()).toBe('ZZ102 cần học xong ZZ101 ở một học kỳ trước.');
    expect(card.get('.where').text()).toBe('ZZ102HK1 2026–2027');
    expect(card.get('[data-test="issue-fact"]').text()).toBe('ZZ101');
    const source = violations!.get('[data-test="citation"]');
    expect(source.attributes('href')).toContain('Quy-che-dao-tao');
    expect(source.attributes('title')).toBe('Mở quy chế: QĐ 1175/QĐ-KHTN Điều 3.1.c');
    expect(source.attributes('aria-label')).toBe('Xem quy định: QĐ 1175/QĐ-KHTN Điều 3.1.c');
    expect(card.get('[data-test="go-to"]').text()).toContain('Đến môn');
    expect(panel.get('[data-test="groups-short"]').text()).toBe('1 nhóm còn thiếu');
    const strip = w.get('[data-test="status-strip"]');
    expect(strip.get('[data-test="estimate"]').text()).toBe('Chưa đủ để tốt nghiệp');
    expect(strip.get('.legend').text()).toBe('Tín chỉ tính vào tốt nghiệp8 đã đạt hoặc đã xếp12 còn thiếu');
    expect(w.get('[data-test="issues-mini-count"]').text()).toBe('1');
    expect(panel.get('[data-test="unknowns"] summary').text()).toBe('Chưa có dữ liệu (1)');
    expect(panel.get('[data-test="unknowns"]').text()).toContain('Bạn hỏi lại trường trước khi đăng ký');
    expect(panel.get('[data-test="coverage"] h3').text()).toBe('Tiến độ theo nhóm1 nhóm còn thiếutín chỉ');
    expect(panel.get('[data-test="coverage-group"]').text()).toContain('0/4 tín chỉ');
  });

  it('shows a load with a course of unknown credits as a lower bound, and a course placed again while in progress as a flag', async () => {
    const t1 = { year: 2026, number: 1 } as const;
    const { w } = await render({
      reports: [
        report({
          terms: [{ term: t1, kind: 'main', credits: 4, caps: { min: 10, max: 22 } }],
          issues: [
            issue({ code: 'load_not_checked', kind: 'unknown', term: t1, credits: 4, citation: 'QĐ 1175/QĐ-KHTN Điều 7.2' }),
            issue({ code: 'already_in_progress', kind: 'flag', term: t1, position: 0, courseCode: 'ZZ101', citation: 'QĐ 1175/QĐ-KHTN Điều 14.2' }),
            issue({ code: 'credits_not_recorded', kind: 'unknown', term: t1, position: 1, courseCode: 'ZZ102' }),
          ],
        }),
      ],
    });
    const term = row(w, '2026-1');
    expect(term.get('[data-test="load"]').text()).toBe('Ít nhất 4 / 22 tín chỉ · từ 10 đến 22 tín chỉ');
    expect(term.get('[data-test="row-issue-unknown"]').text()).toBe(
      'Chưa có dữ liệu: Có môn chưa rõ số tín chỉ, nên học kỳ này có ít nhất 4 tín chỉ; chưa kiểm tra giới hạn tín chỉ. QĐ 1175/QĐ-KHTN Điều 7.2',
    );
    expect(tile(w, 'ZZ101').get('[data-test="tile-issue-flag"]').text()).toContain(
      'ZZ101 đang học ở học kỳ trước và lộ trình coi như sẽ đạt: học lại để cải thiện điểm, hoặc học lại nếu trượt.',
    );
  });

  it('shows a course placed in a term that is over with no result as a flag on its tile (decision R1, #240 and #308)', async () => {
    const t1 = { year: 2026, number: 1 } as const;
    const { w } = await render({
      reports: [
        report({
          terms: [{ term: t1, kind: 'main', credits: 8, caps: { min: 10, max: 22 } }],
          issues: [issue({ code: 'past_term_no_attempt', kind: 'flag', term: t1, position: 0, courseCode: 'ZZ101', citation: 'QĐ 1175/QĐ-KHTN Điều 11.4' })],
        }),
      ],
    });
    expect(tile(w, 'ZZ101').get('[data-test="tile-issue-flag"]').text()).toContain('ZZ101 xếp ở học kỳ đã qua nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt.');
    expect(w.get('[data-test="issues-panel"]').text()).toContain('Học kỳ đã qua, chưa có kết quả');
  });

  it('shows no load, cap or issue the rule engine did not report', async () => {
    const { w } = await render({ reports: [report()] });
    expect(w.find('[data-test="load"]').exists()).toBe(false);
    expect(w.find('.tmeter').exists()).toBe(false);
    expect(w.findAll('.has-violation, .has-flag')).toHaveLength(0);
    expect(w.get('[data-test="no-issues"]').text()).toBe('Không có gì cần sửa');
  });

  it('never says "no problem" while a group is short or a rule could not be checked', async () => {
    const shortGroup = { id: 'g-elec', name: 'Tự chọn thử', nameEn: null, kind: 'elective' as const, requiredCredits: 4, credits: 0, remainingCredits: 4, met: false };
    const { w } = await render({ reports: [report({ coverage: { ...REPORT.coverage, groups: [shortGroup] } })] });
    expect(w.get('[data-test="no-issues"]').text()).toBe('Không có gì cần sửa');
    expect(w.get('[data-test="no-issues"] .icon').classes()).not.toContain('ok');
    expect(w.get('[data-test="groups-short"]').text()).toBe('1 nhóm còn thiếu');
    expect(w.get('[data-test="estimate"]').classes()).not.toContain('bad');
    wrapper!.unmount();
    const unknown = issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term: { year: 2026, number: 1 }, position: 0, courseCode: 'ZZ101' });
    const again = await render({ reports: [report({ issues: [unknown] })] });
    expect(again.w.get('[data-test="no-issues"]').text()).toBe('Không có gì cần sửa');
    expect(again.w.get('[data-test="unknowns"] summary').text()).toBe('Chưa có dữ liệu (1)');
    expect(again.w.get('[data-test="no-issues"] .icon').classes()).not.toContain('ok');
  });

  describe('credits already earned beside credits only planned', () => {
    const group = { id: 'g-elec', name: 'Tự chọn thử', nameEn: null, kind: 'elective' as const, requiredCredits: 16, credits: 14, remainingCredits: 2, met: false };
    const open = { ...group, id: 'g-open', name: 'Tự do thử', requiredCredits: null, credits: 3, remainingCredits: null, met: true };
    const checked = report({ coverage: { ...REPORT.coverage, groups: [group, open], totalRequired: 40, totalCredits: 26, totalRemaining: 14 } });
    const audited = { ...group, passedCredits: 8, overflowInCredits: 2 };
    const audit = (curriculumCode: string) => ({ curriculumCode, credits: { towardTotal: 10 }, terms: [], groups: [{ ...audited, courses: [] }], combinedMinimums: [] });
    const code = plan().curriculum.code;

    it.each([
      ['vi', '10 đã đạt16 đã xếp14 còn thiếu', '4 đã xếp', 'không yêu cầu tối thiểu'],
      ['en', '10 earned16 planned14 missing', '4 planned', 'no minimum'],
    ] as const)('draws the two apart from the audit and the plan check (%s)', async (lang, legend, planned, noMinimum) => {
      const { w } = await render({ reports: [checked], routes: { 'GET /users/me/audit': audit(code) } });
      useLocale().set(lang);
      await flushPromises();
      expect(w.get('[data-test="strip-credits"] ul').text()).toBe(legend);
      const [row, free] = w.findAll('[data-test="coverage-group"]');
      expect(row!.text()).toContain('14/16');
      expect(row!.find('.note').exists()).toBe(false);
      expect(row!.get('.v').attributes('title')).toContain(planned);
      expect(row!.get('[role="progressbar"]').attributes('aria-valuetext')).toContain(planned);
      expect(row!.findAll('.progress-part').map((part) => part.attributes('style'))).toEqual(['width: 62.5%;', 'width: 25%;']);
      expect(free!.get('.v').attributes('title')).toContain(noMinimum);
      expect(free!.find('[role="progressbar"]').exists()).toBe(false);
      expect(free!.find('.icon.sm').exists()).toBe(false);
    });

    it('does not call credits earned when the audit is of another curriculum', async () => {
      const { w } = await render({ reports: [checked], routes: { 'GET /users/me/audit': audit('ZZ-OTHER') } });
      expect(w.get('[data-test="strip-credits"] ul').text()).toBe('26 đã đạt hoặc đã xếp14 còn thiếu');
      expect(w.get('[data-test="coverage-group"] .v').attributes('title')).toBe('14/16 tín chỉ');
    });
  });

  it.each([
    { lang: 'en', name: 'Graduation knowledge', action: 'Credits count once one option is complete: ZZT1 or ZZT2 + ZZT3', oldAction: '10 cr short' },
    { lang: 'vi', name: 'Kiến thức tốt nghiệp', action: 'Chỉ tính tín chỉ khi đủ một phương án: ZZT1 hoặc ZZT2 + ZZT3', oldAction: 'Thiếu 10 tín chỉ' },
  ] as const)('names unfinished graduation options in $lang when a slot covers the credits', async ({ lang, name, action, oldAction }) => {
    const missingOptions = [['ZZT1'], ['ZZT2', 'ZZT3']];
    const requirementGroupId = 'tn';
    const graduationGroup = { id: requirementGroupId, name, nameEn: null, kind: 'elective' as const, requiredCredits: 10, credits: 10, remainingCredits: 10, met: false, missingOptions };
    const { w } = await render({
      reports: [report({
        coverage: { ...REPORT.coverage, groups: [graduationGroup] },
        issues: [issue({ code: 'requirement_not_covered', kind: 'violation', requirementGroupId, credits: 10, limit: 10, missingOptions })],
      })],
    });
    useLocale().set(lang);
    await flushPromises();
    const coverage = w.get('[data-test="coverage"] .cov-list');
    expect(coverage.text()).toContain(name);
    expect(coverage.text()).toContain(action);
    expect(coverage.text()).not.toContain(oldAction);
  });

  it('adds a course found by search to the chosen term, saves the board and checks it again', async () => {
    const { w, sent, checks } = await render();
    expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toEqual(['ZZ201', 'ZZ414']);
    await w.get('#course-search').setValue('giai thuat');
    expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toEqual(['ZZ201']);
    const regions = statusRegions(w.get('[data-test="tray"]'));
    await chooseOption(w.get('[data-test="add-to"]'), 'HK2 2026–2027');
    await w.get('[data-test="add-ZZ201"]').trigger('click');
    await flushPromises();
    expect(sent).toEqual([
      [
        { term: { year: 2026, number: 1 }, placements: [course('ZZ101'), course('ZZ102')] },
        { term: { year: 2026, number: 2 }, placements: [course('ZZ201')] },
      ],
    ]);
    expect(checks()).toBe(2);
    expect(rowCodes(w)[1]).toBe('HK2 2026–2027: ZZ201');
    expect(w.get('[data-test="announcer"]').text()).toBe('Đã thêm ZZ201 vào HK2 2026–2027.');
    expect(w.get('[data-test="tray"] [role="status"]').text()).toBe('Không có môn nào khớp.');
    expect(regions.map((region) => region.textContent)).toContain('Không có môn nào khớp.');
  });

  it('says in a toast which term the "+" of the course list and of an elective slot added to', async () => {
    const { w } = await render();
    await chooseOption(w.get('[data-test="add-to"]'), 'HK2 2026–2027');
    await w.get('[data-test="add-ZZ201"]').trigger('click');
    expect(useToast().message).toBe('Đã thêm ZZ201 vào HK2 2026–2027.');
    useToast().show('');
    await w.get('[data-test="add-slot"]').trigger('click');
    expect(useToast().message).toBe(PLANNER_MESSAGES.vi.added(PLANNER_MESSAGES.vi.slot(CURRICULUM.requirementGroups[1]!.name), 'HK2 2026–2027'));
  });

  it('says every course is placed inside a status region the tray held before the last course left it', async () => {
    const { w } = await render();
    const regions = statusRegions(w.get('[data-test="tray"]'));
    await chooseOption(w.get('[data-test="add-to"]'), 'HK2 2026–2027');
    for (const code of ['ZZ201', 'ZZ414']) {
      await w.get(`[data-test="add-${code}"]`).trigger('click');
      await flushPromises();
    }
    expect(regions.map((region) => region.textContent)).toContain(PLANNER_MESSAGES.vi.allPlaced);
  });

  it('keeps the focus on a control in view after adding from the tray or removing a term’s last course (A11Y-01b, #119)', async () => {
    const { w } = await render();
    const addButton = (code: string) => w.get(`[data-test="add-${code}"]`).element as HTMLElement;
    addButton('ZZ201').focus();
    await w.get('[data-test="add-ZZ201"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(addButton('ZZ414'));
    await w.get('[data-test="add-ZZ414"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(w.get('#course-search').element);

    await tile(w, 'ZZ101').get('[data-test="remove"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(tile(w, 'ZZ102').element);
    await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(rowCodes(w)[1]).toBe('HK2 2026–2027: ZZ102');
    await tile(w, 'ZZ102').get('[data-test="remove"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(row(w, '2026-2').get('h3').element);
  });

  it('moves a course a term later or earlier and removes one, saving each change', async () => {
    const { w, sent } = await render();
    await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101', 'HK2 2026–2027: ZZ102']);
    expect(document.activeElement).toBe(tile(w, 'ZZ102').element);
    await tile(w, 'ZZ102').get('[data-test="earlier"]').trigger('click');
    await flushPromises();
    await tile(w, 'ZZ101').get('[data-test="remove"]').trigger('click');
    await flushPromises();
    expect(sent).toEqual([
      [
        { term: { year: 2026, number: 1 }, placements: [course('ZZ101')] },
        { term: { year: 2026, number: 2 }, placements: [course('ZZ102')] },
      ],
      [{ term: { year: 2026, number: 1 }, placements: [course('ZZ101'), course('ZZ102')] }],
      [{ term: { year: 2026, number: 1 }, placements: [course('ZZ102')] }],
    ]);
    expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toContain('ZZ101');
    expect(tile(w, 'ZZ102').get('[data-test="earlier"]').attributes('disabled')).toBeDefined();
  });

  it('moves a course with the keyboard: Space lifts, arrows pick a term, Enter drops, Escape cancels (A1)', async () => {
    const { w, sent } = await render();
    const zz101 = tile(w, 'ZZ101');
    await zz101.trigger('keydown', { key: ' ' });
    expect(zz101.classes()).toContain('lifted');
    expect(w.get('[data-test="announcer"]').text()).toContain('Đã nhấc ZZ101 ở HK1 2026–2027.');
    await zz101.trigger('keydown', { key: 'ArrowDown' });
    await zz101.trigger('keydown', { key: 'ArrowDown' });
    expect(row(w, '2026-3').classes()).toContain('drop-target');
    await zz101.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(rowCodes(w).slice(0, 3)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027:', 'HK3 2026–2027: ZZ101']);
    expect(sent).toHaveLength(1);

    const zz102 = tile(w, 'ZZ102');
    await zz102.trigger('keydown', { key: ' ' });
    await zz102.trigger('keydown', { key: 'ArrowDown' });
    await zz102.trigger('keydown', { key: 'Escape' });
    await flushPromises();
    expect(sent).toHaveLength(1);
    expect(w.get('[data-test="announcer"]').text()).toBe('Đã hủy chuyển ZZ102.');

    await tile(w, 'ZZ102').trigger('keydown', { key: 'Delete' });
    await flushPromises();
    expect(sent[1]).toEqual([{ term: { year: 2026, number: 3 }, placements: [course('ZZ101')] }]);
  });

  it('removes a course with Backspace, the key a Mac labels "delete"', async () => {
    const { w, sent } = await render();
    await tile(w, 'ZZ102').trigger('keydown', { key: 'Backspace' });
    await flushPromises();
    expect(sent[0]).toEqual([{ term: { year: 2026, number: 1 }, placements: [course('ZZ101')] }]);
  });

  it('leaves the board without the page-wide drag class while a tile is lifted, so lifting does not restyle the whole board', async () => {
    const { w } = await render();
    await tile(w, 'ZZ101').trigger('keydown', { key: ' ' });
    expect(tile(w, 'ZZ101').classes()).toContain('lifted');
    expect(w.get('.planner-main').classes()).not.toContain('dragging');
  });

  it('places a course dragged from the list, and removes a tile dragged back to it', async () => {
    const { w, sent } = await render();
    await press(w.get('[data-test="pool-ZZ414"]'));
    await hover(row(w, '2027-1'));
    expect(w.get('[data-test="pool-ZZ414"]').classes()).toContain('dragging-src');
    expect(row(w, '2027-1').get('[data-test="placeholder"]').text()).toBe('ZZ414+4 tín chỉ');
    expect(w.find('[data-test="drop-bin"]').exists()).toBe(false);
    await release();
    expect(rowCodes(w)[3]).toBe('HK1 2027–2028: ZZ414');
    await press(tile(w, 'ZZ414'));
    await hover(null);
    await hover(w.get('[data-test="tray"]'));
    await release();
    expect(rowCodes(w)[3]).toBe('HK1 2027–2028:');
    expect(sent).toHaveLength(2);
    expect(document.querySelector('.ghost-tile')).toBeNull();
  });

  it('shows no dashed placeholder on the row a held tile comes from, and shows it on another row', async () => {
    const { w } = await render();
    await press(tile(w, 'ZZ102'));
    await hover(row(w, '2026-1'));
    expect(row(w, '2026-1').find('[data-test="placeholder"]').exists()).toBe(false);
    await hover(row(w, '2026-2'));
    expect(row(w, '2026-2').get('[data-test="placeholder"]').text()).toContain('ZZ102');
    await release();
  });

  it('sends a placed course back to the list when it is dropped on the bin that shows while it is held', async () => {
    const { w, sent } = await render();
    await press(tile(w, 'ZZ102'));
    expect(w.find('[data-test="drop-bin"]').exists()).toBe(false);
    await hover(null);
    await hover(w.get('[data-test="drop-bin"]'));
    expect(w.get('[data-test="drop-bin"]').classes()).toContain('over');
    await release();
    expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ101');
    expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toContain('ZZ102');
    expect(w.find('[data-test="drop-bin"]').exists()).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it('puts a course back where it was when it is released over nothing', async () => {
    const { w, sent } = await render();
    await press(tile(w, 'ZZ101'));
    await hover(null);
    await release();
    expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ101 ZZ102');
    expect(sent).toHaveLength(0);
    expect(document.body.classList.contains('dragging')).toBe(false);
  });

  it('marks the issues as being re-checked until the save brings the new report', async () => {
    const puts = held();
    const { w, sent } = await render({
      reports: [REPORT, report()],
      routes: {
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
          return puts.respond();
        },
      },
    });
    await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
    expect(row(w, '2026-2').classes()).toContain('stale');
    expect(w.find('[data-test="previous-check"]').exists()).toBe(false);
    expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(false);
    puts.answer(savedAnswer(sent[0]!));
    await flushPromises();
    expect(w.find('[data-test="checking"]').exists()).toBe(false);
    expect(tile(w, 'ZZ102').classes()).not.toContain('has-violation');
  });

  it('shows an edit’s result from the save’s answer, with no second request (#248)', async () => {
    const afterMove = report({
      issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: { year: 2026, number: 1 }, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] })],
    });
    const { w, checks, fetch } = await render({ reports: [report(), afterMove] });
    expect(tile(w, 'ZZ102').classes()).not.toContain('has-violation');
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
    expect(checks()).toBe(2);
    const issueRequests = fetch.mock.calls.filter(([input]) => String(input).endsWith(`/plans/${PLAN_ID}/issues`));
    expect(issueRequests).toHaveLength(1);
  });

  describe('a drop draws the result its preview already holds (#248)', () => {
    const PUT_PLACEMENTS = `PUT /plans/${PLAN_ID}/placements`;
    const OPENED = report({ issues: [issue({ code: 'not_offered', kind: 'violation', term: { year: 2026, number: 1 }, position: 0, courseCode: 'ZZ101', offeredTermNumbers: [2] })] });
    const ZZ102_BEFORE_ZZ101 = report({
      issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: { year: 2026, number: 1 }, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] })],
    });

    async function renderHeld(options: Options = {}) {
      const puts = held();
      const rendered = await render({
        ...options,
        routes: {
          [PUT_PLACEMENTS]: (init: RequestInit) => {
            rendered.sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
            return puts.respond();
          },
        },
      });
      const requestsSince = (count: number) => rendered.fetch.mock.calls.slice(count).map(([input, init]) => `${init?.method ?? 'GET'} ${new URL(String(input), 'http://x').pathname}`);
      return { ...rendered, puts, requestsSince };
    }

    async function liftZz101ToNextTerm(w: VueWrapper): Promise<void> {
      const zz101 = tile(w, 'ZZ101');
      await zz101.trigger('keydown', { key: ' ' });
      await zz101.trigger('keydown', { key: 'ArrowDown' });
      await flushPromises();
    }

    const showsFreshResult = (w: VueWrapper) => {
      expect(w.get('[data-test="issues-panel"]').attributes('aria-busy')).toBe('false');
      expect(w.find('[data-test="checking"]').exists()).toBe(false);
      expect(w.find('[data-test="previous-check"]').exists()).toBe(false);
    };

    it('draws a keyboard drop’s result before its save answers, with the save its only request', async () => {
      const { w, sent, fetch, puts, requestsSince } = await renderHeld({ reports: [OPENED, ZZ102_BEFORE_ZZ101], previews: () => ZZ102_BEFORE_ZZ101 });
      await liftZz101ToNextTerm(w);
      const before = fetch.mock.calls.length;
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
      showsFreshResult(w);
      await flushPromises();
      expect(requestsSince(before)).toEqual([`PUT /api/plans/${PLAN_ID}/placements`]);
      puts.answer(savedAnswer(sent[0]!));
      await flushPromises();
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
      showsFreshResult(w);
      expect(requestsSince(before)).toHaveLength(1);
    });

    it('draws a course dragged from the list with its preview’s result before its save answers', async () => {
      const placedLate = report({
        issues: [issue({ code: 'not_offered', kind: 'violation', term: { year: 2027, number: 1 }, position: 0, courseCode: 'ZZ414', offeredTermNumbers: [2] })],
      });
      const { w, fetch, requestsSince } = await renderHeld({ reports: [OPENED, placedLate], previews: () => placedLate });
      await press(w.get('[data-test="pool-ZZ414"]'));
      await hover(row(w, '2027-1'));
      const before = fetch.mock.calls.length;
      window.dispatchEvent(pointer('pointerup', 60));
      await w.vm.$nextTick();
      expect(tile(w, 'ZZ414').classes()).toContain('has-violation');
      showsFreshResult(w);
      await flushPromises();
      expect(requestsSince(before)).toEqual([`PUT /api/plans/${PLAN_ID}/placements`]);
    });

    it('keeps the drop’s result when an earlier save was still out, and shows each save’s own check', async () => {
      const { w, sent, puts, checks } = await renderHeld({ reports: [OPENED, OPENED, ZZ102_BEFORE_ZZ101], previews: () => ZZ102_BEFORE_ZZ101 });
      await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
      await tile(w, 'ZZ102').get('[data-test="earlier"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
      await liftZz101ToNextTerm(w);
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
      showsFreshResult(w);
      puts.answer(savedAnswer(sent[0]!));
      await flushPromises();
      expect(sent).toHaveLength(2);
      showsFreshResult(w);
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
      puts.answer(savedAnswer(sent[1]!));
      await flushPromises();
      expect(checks()).toBe(3);
      showsFreshResult(w);
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
    });

    it('waits for the save’s check when the drop’s preview failed', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w, sent, puts } = await renderHeld({ reports: [OPENED, ZZ102_BEFORE_ZZ101], previews: () => 503 });
      await liftZz101ToNextTerm(w);
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
      expect(w.get('[data-test="issues-panel"]').attributes('aria-busy')).toBe('true');
      expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
      puts.answer(savedAnswer(sent[0]!));
      await flushPromises();
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
      showsFreshResult(w);
    });

    const showsOpenedResult = (w: VueWrapper) => {
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101 ZZ102', 'HK2 2026–2027:']);
      expect(tile(w, 'ZZ101').classes()).toContain('has-violation');
      expect(tile(w, 'ZZ102').classes()).not.toContain('has-violation');
      showsFreshResult(w);
    };

    it('ends on the saved board’s check, not the drop’s, when the drop’s save is refused', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w, puts } = await renderHeld({ reports: [OPENED, OPENED], previews: () => ZZ102_BEFORE_ZZ101 });
      await liftZz101ToNextTerm(w);
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
      puts.answer(new Response(null, { status: 409 }));
      await flushPromises();
      showsOpenedResult(w);
    });

    it('goes back to the saved board’s report when the session ends during the drop’s save', async () => {
      const { w, puts, checks } = await renderHeld({ reports: [OPENED], previews: () => ZZ102_BEFORE_ZZ101 });
      await liftZz101ToNextTerm(w);
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
      expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
      puts.answer(new Response(null, { status: 401 }));
      await flushPromises();
      expect(checks()).toBe(1);
      showsOpenedResult(w);
    });

    it('says it is checking after an undo while the drop’s save is out, and ends on the undone board’s check', async () => {
      const { w, sent, puts } = await renderHeld({ reports: [OPENED, ZZ102_BEFORE_ZZ101, OPENED], previews: () => ZZ102_BEFORE_ZZ101 });
      await liftZz101ToNextTerm(w);
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
      showsFreshResult(w);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
      await flushPromises();
      expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
      puts.answer(savedAnswer(sent[0]!));
      await flushPromises();
      expect(sent).toHaveLength(2);
      expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
      puts.answer(savedAnswer(sent[1]!));
      await flushPromises();
      showsOpenedResult(w);
    });
  });

  it('puts back the saved board and says so when a save fails, never reporting it saved (PLAN-01e)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ routes: { [`PUT /plans/${PLAN_ID}/placements`]: status(503) } });
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101 ZZ102', 'HK2 2026–2027:']);
    expect(w.get('[data-test="save-error"]').text()).toBe('Chưa lưu được. Lộ trình đã trở về bản lưu gần nhất.');
    expect(w.get('[data-test="save-state"]').text()).toBe('Chưa lưu');
  });

  it('keeps the board and sends it again when a save is rate limited (429), never putting the change back', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    vi.setSystemTime(FIRST_OCTOBER_2026_IN_VIETNAM);
    let puts = 0;
    const { w, sent } = await render({
      routes: {
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          const { terms } = sentBody(init) as { terms: PlanTerm[] };
          sent.push(terms);
          return ++puts <= 2 ? new Response(null, { status: 429 }) : savedAnswer(terms);
        },
      },
    });
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(sent).toHaveLength(1);
    expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
    expect(w.get('[data-test="save-state"]').text()).not.toBe('Chưa lưu');
    await vi.advanceTimersByTimeAsync(2000);
    await vi.advanceTimersByTimeAsync(5000);
    await flushPromises();
    expect(sent).toHaveLength(3);
    expect(sent[2]).toEqual(sent[0]);
    expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
    expect(w.find('[data-test="save-error"]').exists()).toBe(false);
  });

  describe('when the plan changed somewhere else since it was opened (#531)', () => {
    const NEWER = '2026-10-02T00:00:00.000Z';
    const changed = () => Response.json({ statusCode: 409, code: 'plan_changed', message: 'The plan changed' }, { status: 409 });
    const elsewhere: PlanTerm[] = [{ term: { year: 2026, number: 2 }, placements: [course('ZZ103')] }];

    async function renderWithServerPlan(later: Plan) {
      const versions: (string | undefined)[] = [];
      let opened = false;
      const app = await render({
        routes: {
          [`GET /plans/${PLAN_ID}`]: () => {
            const answer = opened ? later : plan(SAVED);
            opened = true;
            return Response.json(answer);
          },
          [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
            const { terms, expectedUpdatedAt } = sentBody(init) as { terms: PlanTerm[]; expectedUpdatedAt?: string };
            versions.push(expectedUpdatedAt);
            return expectedUpdatedAt === later.updatedAt ? savedAnswer(terms) : changed();
          },
        },
      });
      return { ...app, versions };
    }

    it('shows the newer board and says the unsaved change was not kept, never sending over it', async () => {
      const { w, versions } = await renderWithServerPlan(plan(elsewhere, { updatedAt: NEWER }));
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(versions).toEqual([plan(SAVED).updatedAt]);
      expect(rowCodes(w)).toContain('HK2 2026–2027: ZZ103');
      expect(w.find('[data-test="tile-ZZ101"]').exists()).toBe(false);
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      const notice = w.get('[data-test="changed-elsewhere"]');
      expect(notice.attributes('role')).toBe('alert');
      expect(notice.text()).toContain(PLANNER_MESSAGES.vi.changedElsewhere);
    });

    it('keeps saying so through the next saves, until the student dismisses it', async () => {
      const { w, versions } = await renderWithServerPlan(plan(elsewhere, { updatedAt: NEWER }));
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      await tile(w, 'ZZ103').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(versions.at(-1)).toBe(NEWER);
      await w.get('[data-test="changed-elsewhere"] button').trigger('click');
      await flushPromises();
      expect(w.find('[data-test="changed-elsewhere"]').exists()).toBe(false);
      expect(document.activeElement).toBe(w.get('h1').element);
    });

    describe('after a save whose answer was lost, with the plan out of reach', () => {
      async function renderAfterLostAnswer() {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const server = { plan: plan(SAVED), saves: 0, online: true };
        const store = (terms: PlanTerm[]) => (server.plan = plan(terms, { updatedAt: `2026-10-02T00:00:0${++server.saves}.000Z` }));
        const lost = () => new Response(null, { status: 503 });
        const { w } = await render({
          routes: {
            [`GET /plans/${PLAN_ID}`]: () => (server.online ? Response.json(server.plan) : lost()),
            [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
              const { terms, expectedUpdatedAt } = sentBody(init) as { terms: PlanTerm[]; expectedUpdatedAt?: string };
              if (expectedUpdatedAt !== server.plan.updatedAt) return changed();
              store(terms);
              return server.online ? Response.json(savedPlan(terms, REPORT, { updatedAt: server.plan.updatedAt })) : lost();
            },
          },
        });
        server.online = false;
        await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
        await flushPromises();
        expect(w.find('[data-test="save-error"]').exists()).toBe(true);
        expect(server.saves).toBe(1);
        server.online = true;
        return { w, server, store };
      }

      it('takes that save for the student’s own and saves the next change', async () => {
        const { w, server } = await renderAfterLostAnswer();
        await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
        await flushPromises();
        expect(server.saves).toBe(2);
        expect(server.plan.terms).toEqual([
          { term: { year: 2026, number: 1 }, placements: [course('ZZ101')] },
          { term: { year: 2026, number: 2 }, placements: [course('ZZ102')] },
        ]);
        expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101', 'HK2 2026–2027: ZZ102']);
        expect(w.find('[data-test="changed-elsewhere"]').exists()).toBe(false);
        expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      });

      it('still shows the newer plan when another device changed it after that', async () => {
        const { w, server, store } = await renderAfterLostAnswer();
        store(elsewhere);
        await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
        await flushPromises();
        expect(server.plan.terms).toEqual(elsewhere);
        expect(rowCodes(w)).toContain('HK2 2026–2027: ZZ103');
        expect(w.find('[data-test="changed-elsewhere"]').exists()).toBe(true);
      });
    });

    it('saves the change after all when only the plan’s name changed', async () => {
      const { w, versions } = await renderWithServerPlan(plan(SAVED, { name: 'Tên mới', updatedAt: NEWER }));
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(versions).toEqual([plan(SAVED).updatedAt, NEWER]);
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
      expect(w.find('[data-test="changed-elsewhere"]').exists()).toBe(false);
    });

    it('keeps the board on screen when the plan already holds it', async () => {
      const mine: PlanTerm[] = [
        { term: { year: 2026, number: 1 }, placements: [course('ZZ102')] },
        { term: { year: 2026, number: 2 }, placements: [course('ZZ101')] },
      ];
      const { w, versions } = await renderWithServerPlan(plan(mine, { updatedAt: NEWER }));
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(versions).toHaveLength(1);
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
      expect(w.get('[data-test="save-state"]').text()).not.toBe('Chưa lưu');
    });
  });

  it.each([404, 500])('takes back the toast of "+" when the save is answered with %i', async (code) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ routes: { [`PUT /plans/${PLAN_ID}/placements`]: status(code, { statusCode: code, code: 'synthetic', message: 'Synthetic' }) } });
    await w.get('[data-test="add-ZZ201"]').trigger('click');
    await flushPromises();
    expect(useToast().message).toBe('');
  });

  it('takes back the toast of "+" when the plan was changed on another device', async () => {
    let changed = false;
    const { w } = await render({
      routes: {
        [`GET /plans/${PLAN_ID}`]: () => Response.json(changed ? plan([], { updatedAt: '2027-01-01T00:00:00.000Z' }) : plan(SAVED)),
        [`PUT /plans/${PLAN_ID}/placements`]: () => {
          changed = true;
          return new Response(JSON.stringify({ statusCode: 409, code: 'plan_changed', message: 'Synthetic' }), { status: 409, headers: { 'content-type': 'application/json' } });
        },
      },
    });
    await w.get('[data-test="add-ZZ201"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="changed-elsewhere"]').exists()).toBe(true);
    expect(useToast().message).toBe('');
  });

  describe('when the plan was deleted somewhere else', () => {
    const gone = status(404, { statusCode: 404, code: 'not_found', message: 'Plan not found' });

    async function moveLater(w: VueWrapper): Promise<void> {
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      if (w.find('[data-test="issues-failed"]').exists()) await retryCheck(w);
    }
    const findATerm = (w: VueWrapper) => w.get('[data-test="check-issue-move"]').trigger('click');
    const lift = (w: VueWrapper) => tile(w, 'ZZ101').trigger('keydown', { key: ' ' });
    const copyAsWhatIf = (w: VueWrapper) => w.get('[data-test="what-if"]').trigger('click');

    it.each([
      ['a save', { [`PUT /plans/${PLAN_ID}/placements`]: gone }, moveLater],
      ['the check after a save', { [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => Response.json({ ...plan((sentBody(init) as { terms: PlanTerm[] }).terms), check: null }), [`GET /plans/${PLAN_ID}/issues`]: failingFirst(async () => gone()) }, moveLater],
      ['"Find a term"', { [`POST /plans/${PLAN_ID}/issues/drops`]: gone }, findATerm],
      ['the preview of a lifted course', { [`POST /plans/${PLAN_ID}/issues/drops`]: gone }, lift],
      ['a what-if copy', { [`POST /plans/${PLAN_ID}/duplicate`]: gone }, copyAsWhatIf],
    ])('says so and offers the plan list when %s finds it gone', async (_name, routes, act) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      let deleted = false;
      const { w } = await render({
        routes: {
          [`GET /plans/${PLAN_ID}`]: () => (deleted ? gone() : Response.json(plan(SAVED))),
          [`GET /plans/${PLAN_ID}/issues`]: () => (deleted ? gone() : Response.json(REPORT)),
          ...routes,
        },
      });
      deleted = true;
      await act(w);
      await flushPromises();
      expect(w.get('[role="alert"]').text()).toContain(PLANNER_MESSAGES.vi.notFound);
      expect(w.get('[role="alert"] a').attributes('href')).toBe('/plans/all');
      expect(w.get('h1').text()).toBe(PLANNER_MESSAGES.vi.title);
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(w.find('[data-test="share-plan"]').exists()).toBe(false);
      expect(useToast().message).toBe('');
    });
  });

  it('shows the server’s reason when it refuses a board (400)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ routes: { [`PUT /plans/${PLAN_ID}/placements`]: status(400, { statusCode: 400, code: 'validation_failed', message: ['courseCode is not in the catalog'] }) } });
    await tile(w, 'ZZ101').get('[data-test="remove"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="save-error"]').text()).toContain('(courseCode is not in the catalog)');
    expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ101 ZZ102');
  });

  it('marks the server’s English reason as English inside a Vietnamese refusal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ routes: { [`PUT /plans/${PLAN_ID}/placements`]: status(400, { statusCode: 400, code: 'validation_failed', message: ['courseCode is not in the catalog'] }) } });
    await tile(w, 'ZZ101').get('[data-test="remove"]').trigger('click');
    await flushPromises();
    const refusal = w.get('[data-test="save-error"]');
    expect(refusal.text()).toBe('Thay đổi này không được chấp nhận (courseCode is not in the catalog). Lộ trình đã trở về bản lưu gần nhất.');
    expect(refusal.get('[lang="en"]').text()).toBe('courseCode is not in the catalog');
  });

  it('offers a retry when the plan cannot be checked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ reports: [500, REPORT] });
    expect(w.get('[data-test="issues-failed"]').text()).toContain('Chưa kiểm tra được lộ trình.');
    expect(w.get('[data-test="issues-failed"]').classes()).toContain('load-failed');
    await w.get('[data-test="issues-failed"] button').trigger('click');
    await flushPromises();
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
  });

  it('gives back the room the status strip held for the check when the session ends before it answers', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const check = held();
    let asked = 0;
    const { w } = await render({ routes: { [`GET /plans/${PLAN_ID}/issues`]: () => (asked++ === 0 ? new Response(null, { status: 500 }) : check.respond()) } });
    await w.get('[data-test="issues-failed"] button').trigger('click');
    expect(w.findAll('[data-test="strip-placeholder"]')).toHaveLength(2);
    check.answer(new Response(null, { status: 401 }));
    await flushPromises();
    expect(useAuth().signedIn).toBe(false);
    expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(false);
    expect(w.find('[data-test="issues-failed"]').exists()).toBe(false);
  });

  it('still edits the plan when its curriculum cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w, sent } = await render({ routes: { 'GET /programs/APCS/curricula/2024': status(500) } });
    expect(w.get('[data-test="tray"] [role="alert"]').text()).toContain('Chưa tải được danh sách môn');
    expect(tile(w, 'ZZ101').text()).toContain('ZZ101');
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(sent).toHaveLength(1);
  });

  it('adds a term after the last one without saving anything', async () => {
    const { w, sent } = await render();
    await w.get('[data-test="add-row"]').trigger('click');
    await flushPromises();
    expect(rowCodes(w).at(-1)).toBe('HK3 2027–2028:');
    expect(sent).toHaveLength(0);
    expect(w.find('[data-test="checking"]').exists()).toBe(false);
  });

  it('keeps the button that adds a term in view after each term it adds', async () => {
    const { w } = await render();
    const button = w.get('[data-test="add-row"]');
    const scroll = vi.fn();
    button.element.scrollIntoView = scroll;
    await button.trigger('click');
    await flushPromises();
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ block: 'nearest' }));
  });

  it('takes the student from an issue to its course, which glows and takes the focus', async () => {
    const { w } = await render();
    await w.get('[data-test="issue-violation"] [data-test="go-to"]').trigger('click');
    await flushPromises();
    const zz102 = tile(w, 'ZZ102');
    expect(document.activeElement).toBe(zz102.element);
    expect(zz102.classes()).toContain('flash');
  });

  describe('when the student asks for reduced motion', () => {
    const ORIGINAL_SCROLL = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    const scrolls = vi.fn<(options?: ScrollIntoViewOptions) => void>();

    beforeEach(() => {
      askForReducedMotion();
      Element.prototype.scrollIntoView = scrolls;
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      scrolls.mockReset();
      if (ORIGINAL_SCROLL) Object.defineProperty(Element.prototype, 'scrollIntoView', ORIGINAL_SCROLL);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    });

    it('brings the term a lifted course would move to into view without a smooth scroll', async () => {
      const { w } = await render();
      const zz101 = tile(w, 'ZZ101');
      await zz101.trigger('keydown', { key: ' ' });
      await zz101.trigger('keydown', { key: 'ArrowDown' });
      await flushPromises();
      expect(scrolls).toHaveBeenCalled();
      expect(scrolls.mock.calls.map(([options]) => options?.behavior)).not.toContain('smooth');
    });

    it('takes the student from an issue to its course without a glow that would never end', async () => {
      const { w } = await render();
      await w.get('[data-test="issue-violation"] [data-test="go-to"]').trigger('click');
      await flushPromises();
      const zz102 = tile(w, 'ZZ102');
      expect(document.activeElement).toBe(zz102.element);
      expect(zz102.classes()).not.toContain('flash');
    });
  });

  it('never writes this plan’s board into another plan if the editor is reused while saving', async () => {
    const puts = held();
    const other: PlanTerm[][] = [];
    const otherLoad = held();
    const { w, router, sent } = await render({
      routes: {
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
          return puts.respond();
        },
        [`GET /plans/${OTHER_ID}`]: otherLoad.respond,
        [`GET /plans/${OTHER_ID}/issues`]: () => Response.json(report()),
        [`PUT /plans/${OTHER_ID}/placements`]: (init: RequestInit) => {
          const { terms } = sentBody(init) as { terms: PlanTerm[] };
          other.push(terms);
          return Response.json(savedPlan(terms, report(), { id: OTHER_ID, name: 'Nhẹ tải thử' }));
        },
      },
    });
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
    await flushPromises();
    router.currentRoute.value = await loadRouteLocation(router.resolve(`/plans/${OTHER_ID}`));
    await flushPromises();
    puts.answer(savedAnswer(sent[0]!));
    await flushPromises();
    otherLoad.answer(Response.json(plan([{ term: { year: 2026, number: 1 }, placements: [course('ZZ201')] }], { id: OTHER_ID, name: 'Nhẹ tải thử' })));
    await flushPromises();
    expect(other).toEqual([]);
    expect(w.get('h1').text()).toBe('Nhẹ tải thử');
    expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ201');
    await tile(w, 'ZZ201').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(other).toEqual([[{ term: { year: 2026, number: 2 }, placements: [course('ZZ201')] }]]);
    expect(sent).toHaveLength(1);
  });

  it('shows the plan opened last when the load of an earlier one answers late', async () => {
    const first = held();
    const other: PlanTerm[][] = [];
    const { w, router } = await render({
      routes: {
        [`GET /plans/${PLAN_ID}`]: first.respond,
        [`GET /plans/${OTHER_ID}`]: plan([{ term: { year: 2026, number: 1 }, placements: [course('ZZ201')] }], { id: OTHER_ID, name: 'Nhẹ tải thử' }),
        [`GET /plans/${OTHER_ID}/issues`]: () => Response.json(report()),
        [`PUT /plans/${OTHER_ID}/placements`]: (init: RequestInit) => {
          const { terms } = sentBody(init) as { terms: PlanTerm[] };
          other.push(terms);
          return Response.json(savedPlan(terms, report(), { id: OTHER_ID, name: 'Nhẹ tải thử' }));
        },
      },
    });
    await router.push(`/plans/${OTHER_ID}`);
    await flushPromises();
    first.answer(Response.json(plan(SAVED)));
    await flushPromises();
    expect(w.get('h1').text()).toBe('Nhẹ tải thử');
    expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ201');
    await tile(w, 'ZZ201').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(other).toEqual([[{ term: { year: 2026, number: 2 }, placements: [course('ZZ201')] }]]);
  });

  it('checks the saved board again when a save fails after an earlier one went through', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const puts = held();
    const { w, sent, checks } = await render({
      routes: {
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
          return puts.respond();
        },
      },
    });
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
    await flushPromises();
    puts.answer(savedAnswer(sent[0]!));
    await flushPromises();
    puts.answer(new Response(null, { status: 503 }));
    await flushPromises();
    expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
    expect(checks()).toBe(3);
    expect(w.find('[data-test="checking"]').exists()).toBe(false);
    expect(w.findAll('.trow.stale')).toHaveLength(0);
  });

  it('draws an opened plan with its first check, so the status strip does not grow under the board', async () => {
    const issues = held();
    const { w } = await render({ routes: { [`GET /plans/${PLAN_ID}/issues`]: issues.respond } });
    expect(w.find('[data-test="status-strip"]').exists()).toBe(false);
    expect(w.findAll('.trow')).toHaveLength(0);
    issues.answer(Response.json(REPORT));
    await flushPromises();
    expect(w.find('[data-test="estimate"]').exists()).toBe(true);
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
  });

  it('draws the board with its check pending when the first check is slow, and fills the check in from that request', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout'] });
    vi.setSystemTime(FIRST_OCTOBER_2026_IN_VIETNAM);
    const issues = held();
    const { w, fetch } = await render({ routes: { [`GET /plans/${PLAN_ID}/issues`]: issues.respond } });
    expect(w.findAll('.trow')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_WAIT_MS);
    await flushPromises();
    expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ101 ZZ102');
    expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(true);
    expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
    issues.answer(Response.json(REPORT));
    await flushPromises();
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
    expect(w.find('[data-test="strip-placeholder"]').exists()).toBe(false);
    expect(fetch.mock.calls.filter(([input]) => String(input).endsWith(`/plans/${PLAN_ID}/issues`))).toHaveLength(1);
  });

  it('settles the issues when a term is added while a check is in flight', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const issues = held();
    const { w } = await render({ routes: { [`GET /plans/${PLAN_ID}/issues`]: failingFirst(issues.respond) } });
    await retryCheck(w);
    await w.get('[data-test="add-row"]').trigger('click');
    issues.answer(Response.json(REPORT));
    await flushPromises();
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
    expect(w.find('[data-test="checking"]').exists()).toBe(false);
    expect(w.findAll('.trow.stale')).toHaveLength(0);
    expect(w.get('[data-test="issues-panel"]').attributes('aria-busy')).toBe('false');
  });

  it('identifies the previous results when a re-check fails and clears the label after retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ reports: [REPORT, 503, 503, REPORT] });
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="issues-failed"]').text()).toContain('Chưa kiểm tra được lộ trình.');
    expect(w.find('[data-test="checking"]').exists()).toBe(false);
    expect(w.get('[data-test="issues-panel"]').attributes('aria-busy')).toBe('false');
    expect(w.get('[data-test="estimate"]').text()).toContain('Kết quả lần kiểm tra trước');
    expect(w.get('[data-test="issues-failed"]').text()).toContain('kết quả lần trước');

    await retryCheck(w);
    await flushPromises();
    expect(w.find('[data-test="previous-check"]').exists()).toBe(false);
    expect(w.find('[data-test="issues-failed"]').exists()).toBe(false);
  });

  it('drops a report asked for before a save went out', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const issues = held();
    const puts = held();
    const { w, sent } = await render({
      routes: {
        [`GET /plans/${PLAN_ID}/issues`]: failingFirst(issues.respond),
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
          return puts.respond();
        },
      },
    });
    await retryCheck(w);
    await flushPromises();
    await tile(w, 'ZZ101').get('[data-test="remove"]').trigger('click');
    await flushPromises();
    const afterRemoval = report({
      issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: { year: 2026, number: 1 }, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] })],
    });
    issues.answer(Response.json(afterRemoval));
    await flushPromises();
    expect(w.find('[data-test="issue-violation"]').exists()).toBe(false);
    puts.answer(Response.json(savedPlan(sent[0]!, afterRemoval)));
    await flushPromises();
    expect(tile(w, 'ZZ102').classes()).toContain('has-violation');
    expect(w.findAll('[data-test="issue-violation"]')).toHaveLength(1);
  });

  it('replaces a failed check with the save in flight, which brings the check when it ends', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const puts = held();
    const { w, sent, checks } = await render({
      reports: [503, REPORT],
      routes: {
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
          return puts.respond();
        },
      },
    });
    expect(w.find('[data-test="issues-failed"]').exists()).toBe(true);
    await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="issues-failed"]').exists()).toBe(false);
    expect(w.get('[data-test="checking"]').text()).toBe('Đang kiểm tra…');
    expect(checks()).toBe(1);
    puts.answer(savedAnswer(sent[0]!));
    await flushPromises();
    expect(checks()).toBe(2);
    expect(w.find('[data-test="issues-failed"]').exists()).toBe(false);
  });

  it('drops a keyboard lift when a failed save puts the board back', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const puts = held();
    const { w, sent } = await render({
      routes: {
        [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
          sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
          return puts.respond();
        },
      },
    });
    await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="add-row"]').trigger('click');
    const zz101 = tile(w, 'ZZ101');
    await zz101.trigger('keydown', { key: ' ' });
    for (let i = 0; i < 5; i++) await zz101.trigger('keydown', { key: 'ArrowDown' });
    expect(row(w, '2027-3').classes()).toContain('drop-target');
    puts.answer(new Response(null, { status: 503 }));
    await flushPromises();
    expect(tile(w, 'ZZ101').classes()).not.toContain('lifted');
    expect(w.findAll('.trow.drop-target')).toHaveLength(0);
    await tile(w, 'ZZ101').trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(sent).toHaveLength(1);
  });

  it('keeps the add-term button out of the list of terms', async () => {
    const { w } = await render();
    const list = w.get('[role="list"]');
    expect([...list.element.children].every((child) => child.getAttribute('role') === 'listitem')).toBe(true);
    expect(w.find('[data-test="add-row"]').exists()).toBe(true);
  });

  it('clears the old plan heading and actions when the next plan cannot be opened', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const nextPlan = held();
    const { w, router } = await render({ routes: { [`GET /plans/${OTHER_ID}`]: nextPlan.respond } });
    expect(w.get('h1').text()).toBe(plan().name);
    expect(w.find('[data-test="share-plan"]').exists()).toBe(true);

    await router.push(`/plans/${OTHER_ID}`);
    await flushPromises();
    const whileLoading = { title: w.get('h1').text(), canShare: w.find('[data-test="share-plan"]').exists() };
    nextPlan.answer(status(404)());
    await flushPromises();

    const expected = { title: PLANNER_MESSAGES.vi.title, canShare: false };
    expect.soft(whileLoading).toEqual(expected);
    expect({ title: w.get('h1').text(), canShare: w.find('[data-test="share-plan"]').exists() }).toEqual(expected);
  });

  it('says when the plan is not the student’s (404)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ routes: { [`GET /plans/${PLAN_ID}`]: status(404) } });
    expect(w.get('[role="alert"]').text()).toContain('Không tìm thấy lộ trình này.');
  });

  it('signs the student out on a 401', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await render({ routes: { [`GET /plans/${PLAN_ID}`]: status(401) } });
    expect(useAuth().signedIn).toBe(false);
  });
  describe('the prototype gaps (#89)', () => {
    it('counts only the groups still short, not a cohort total still short', async () => {
      const totalShort = report({
        issues: [issue({ code: 'requirement_not_covered', kind: 'violation', credits: 8, limit: 20, citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b' })],
        coverage: { ...REPORT.coverage, groups: [{ ...REPORT.coverage.groups[0]!, credits: 4, remainingCredits: 0, met: true }] },
      });
      const { w } = await render({ reports: [totalShort] });
      expect(w.find('[data-test="groups-short"]').exists()).toBe(false);
    });

    const t1 = { year: 2026, number: 1 } as const;
    const t2 = { year: 2026, number: 2 } as const;
    const termOf = (terms: PlanTerm[], code: string) => terms.find((t) => t.placements.some((p) => p.courseCode === code))?.term;

    describe('issue move suggestions', () => {
      const misplaced = (term: PlanTerm['term'], position: number) =>
        issue({ code: 'not_offered', kind: 'violation', term, position, courseCode: 'ZZ101', offeredTermNumbers: [2] });
      const opened = report({ issues: [misplaced(t1, 0)] });
      const checkMove = (w: VueWrapper) => w.get('[data-test="check-issue-move"]').trigger('click');

      it('explains when the earliest allowed term is beyond the board and suggests adding terms', async () => {
        const requiredTerm = { year: 2031, number: 2 } as const;
        const earliest = issue({ code: 'before_earliest_term', kind: 'violation', term: t1, position: 0, courseCode: 'ZZ101', requiredTerm });
        const { w, sent } = await render({ reports: [report({ issues: [earliest] })], previews: () => report({ issues: [earliest] }) });
        await checkMove(w);
        await flushPromises();
        const result = w.get('[data-test="issue-move-status"]').text();
        expect(result).toContain('ZZ101');
        expect(result).toContain('HK2 2031–2032');
        expect(result).toContain('Thêm học kỳ');
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
        expect(sent).toEqual([]);
      });

      it('checks destinations in one batch and saves only when the student takes the verified move', async () => {
        const { w, sent, previewRequests } = await render({
          reports: [opened, report()],
          previews: (terms) => {
            const to = termOf(terms, 'ZZ101')!;
            return report({ issues: to.year === t2.year && to.number === t2.number ? [] : [misplaced(to, 0)] });
          },
        });
        expect(previewRequests()).toBe(0);
        await checkMove(w);
        await flushPromises();
        expect(previewRequests()).toBe(1);
        expect(sent).toEqual([]);
        const move = w.get('[data-test="apply-issue-move"]');
        expect(move.text()).toContain('HK2 2026–2027');
        await move.trigger('click');
        await flushPromises();
        expect(termOf(sent[0]!, 'ZZ101')).toEqual(t2);
        expect(w.find('[data-test="issue-violation"]').exists()).toBe(false);
        expect(document.activeElement).toBe(tile(w, 'ZZ101').element);
        await w.get('[data-test="undo"]').trigger('click');
        await flushPromises();
        expect(sent[1]).toEqual(SAVED);
      });

      it('offers no destination when each move introduces a prerequisite violation elsewhere and keeps manual moves available', async () => {
        const { w, sent } = await render({
          reports: [opened],
          previews: () => report({ issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: t1, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] })] }),
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveNone);
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
        await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
        await flushPromises();
        expect(termOf(sent[0]!, 'ZZ101')).toEqual(t2);
      });

      it('identifies the course in each check and move button name', async () => {
        const { w } = await render({
          reports: [report({ issues: [misplaced(t1, 0), { ...misplaced(t1, 1), courseCode: 'ZZ102' }] })],
        });
        const checks = w.findAll('[data-test="check-issue-move"]');
        expect(checks.map((button) => button.attributes('aria-label'))).toEqual([
          expect.stringContaining('ZZ101'),
          expect.stringContaining('ZZ102'),
        ]);
        await checks[1]!.trigger('click');
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').attributes('aria-label')).toContain('ZZ102');
      });

      it('distinguishes two move checks for the same course', async () => {
        const prerequisite = issue({
          code: 'prerequisite_not_met', kind: 'violation', term: t1, position: 0, courseCode: 'ZZ101', missingCourseCodes: ['ZZ102'],
        });
        const { w } = await render({ reports: [report({ issues: [misplaced(t1, 0), prerequisite] })] });
        const names = w.findAll('[data-test="check-issue-move"]').map((button) => button.attributes('aria-label'));
        expect(names).toHaveLength(2);
        expect(new Set(names).size).toBe(2);
        expect(names).toEqual(expect.arrayContaining([
          expect.stringContaining(PLANNER_MESSAGES.vi.issueTitle.not_offered),
          expect.stringContaining(PLANNER_MESSAGES.vi.issueTitle.prerequisite_not_met),
        ]));
      });

      it('stops a move check when the session expires', async () => {
        const { w } = await render({ reports: [opened], previews: () => 401 });
        await checkMove(w);
        await flushPromises();
        expect(useAuth().signedIn).toBe(false);
        expect(w.find('[data-test="issue-move-status"]').exists()).toBe(false);
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
      });

      it('reports a failed check and allows the student to retry', async () => {
        const answers = held();
        const { w } = await render({ reports: [opened], routes: { [`POST /plans/${PLAN_ID}/issues/drops`]: answers.respond } });
        await checkMove(w);
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveChecking);
        answers.answer(Response.json({}, { status: 500 }));
        await flushPromises();
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveFailed);
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
        await checkMove(w);
        answers.answer(Response.json({ reports: [{ term: t2, issues: report() }] }));
        await flushPromises();
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(true);
      });

      it('asks the student to wait out Retry-After after a 429 and sends nothing until it passes', async () => {
        const answers = held();
        let asked = 0;
        const { w } = await render({ reports: [opened], routes: { [`POST /plans/${PLAN_ID}/issues/drops`]: () => (asked++, answers.respond()) } });
        await checkMove(w);
        answers.answer(Response.json({}, { status: 429, headers: { 'Retry-After': '2' } }));
        await flushPromises();
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveLimited(2));
        vi.setSystemTime(new Date(FIRST_OCTOBER_2026_IN_VIETNAM.getTime() + 1000));
        await checkMove(w);
        await flushPromises();
        expect(asked).toBe(1);
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveLimited(1));
        vi.setSystemTime(new Date(FIRST_OCTOBER_2026_IN_VIETNAM.getTime() + 2000));
        await checkMove(w);
        answers.answer(Response.json({ reports: [{ term: t2, issues: report() }] }));
        await flushPromises();
        expect(asked).toBe(2);
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(true);
      });

      it('discards a pending suggestion when a manual edit changes the board', async () => {
        const answers = held();
        const { w, sent } = await render({ reports: [opened], routes: { [`POST /plans/${PLAN_ID}/issues/drops`]: answers.respond } });
        await checkMove(w);
        await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
        await flushPromises();
        answers.answer(Response.json({ reports: [{ term: t2, issues: report() }] }));
        await flushPromises();
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
        expect(w.get('[data-test="issue-move-status"]').text()).toBe('');
        expect(termOf(sent[0]!, 'ZZ101')).toEqual(t1);
      });

      it('checks prerequisite violations and clears a ready suggestion when an empty term is added', async () => {
        const { w, sent } = await render();
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').text()).toContain('HK2 2026–2027');
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveReady('HK2 2026–2027'));
        await w.get('[data-test="add-row"]').trigger('click');
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
        expect(sent).toEqual([]);
      });

      it.each([true, false])('waits for the audit before offering a current-term move (in progress: %s)', async (inProgress) => {
        const audit = degreeAudit({
          terms: [{ ...degreeAudit().terms[0]!, term: t1, inProgressCourseCodes: inProgress ? ['ZZ101'] : [] }],
        });
        const auditGate = held();
        const { w } = await render({
          reports: [opened],
          routes: { 'GET /users/me/audit': auditGate.respond },
        });
        expect(w.find('[data-test="check-issue-move"]').exists()).toBe(false);
        auditGate.answer(Response.json(audit));
        await flushPromises();
        expect(w.find('[data-test="check-issue-move"]').exists()).toBe(!inProgress);
        expect(w.find('[data-test="go-to"]').exists()).toBe(true);
      });

      it('keeps a verified move from a future term when the current-term audit arrives', async () => {
        const auditGate = held();
        const { w } = await render({
          reports: [report({ issues: [misplaced(t2, 0)] })],
          routes: {
            [`GET /plans/${PLAN_ID}`]: plan([
              { term: t1, placements: [course('ZZ102')] },
              { term: t2, placements: [course('ZZ101')] },
            ]),
            'GET /users/me/audit': auditGate.respond,
          },
        });
        await checkMove(w);
        await flushPromises();
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(true);

        auditGate.answer(Response.json(degreeAudit({
          terms: [{ ...degreeAudit().terms[0]!, term: t1, inProgressCourseCodes: ['ZZ102'] }],
        })));
        await flushPromises();
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(true);
      });

      it('never suggests a term that is already over', async () => {
        const lastYear = { year: 2025, number: 2 } as const;
        const { w } = await render({
          reports: [report({ issues: [misplaced(t2, 0)] })],
          routes: {
            [`GET /plans/${PLAN_ID}`]: plan([
              { term: lastYear, placements: [course('ZZ102')] },
              { term: t2, placements: [course('ZZ101')] },
            ]),
          },
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').text()).toContain('HK1 2026–2027');
      });

      it('skips an already overloaded destination when the engine reports that its load increases', async () => {
        const t3 = { year: 2026, number: 3 } as const;
        const overload = issue({ code: 'load_above_maximum', kind: 'flag', term: t2, credits: 26, limit: 25 });
        const { w } = await render({
          reports: [report({ issues: [...opened.issues, overload] })],
          routes: { [`GET /plans/${PLAN_ID}`]: plan([...SAVED, { term: t3, placements: [] }]) },
          previews: (terms) => {
            const to = termOf(terms, 'ZZ101')!;
            return report({ issues: [to.number === t2.number ? { ...overload, credits: 30 } : overload] });
          },
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').text()).toContain('HK3 2026–2027');
      });

      it('skips a destination term the move would put above the maximum load and offers the next term', async () => {
        const t3 = { year: 2026, number: 3 } as const;
        const { w } = await render({
          reports: [opened],
          routes: { [`GET /plans/${PLAN_ID}`]: plan([...SAVED, { term: t3, placements: [] }]) },
          previews: (terms) => {
            const to = termOf(terms, 'ZZ101')!;
            if (to.year !== t2.year || to.number !== t2.number) return report();
            return report({ issues: [issue({ code: 'load_above_maximum', kind: 'flag', term: t2, credits: 26, limit: 25 })] });
          },
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').text()).toContain('HK3 2026–2027');
      });

      it('offers no destination when moving the course out drops its term below the minimum load', async () => {
        const { w } = await render({
          reports: [opened],
          previews: () => report({ issues: [issue({ code: 'load_below_minimum', kind: 'flag', term: t1, credits: 4, limit: 14 })] }),
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveNone);
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
      });

      it('offers no destination when the engine reports that the underloaded source drops further', async () => {
        const underload = issue({ code: 'load_below_minimum', kind: 'flag', term: t1, credits: 8, limit: 9 });
        const { w } = await render({
          reports: [report({ issues: [...opened.issues, underload] })],
          previews: () => report({ issues: [{ ...underload, credits: 4 }] }),
        });
        await checkMove(w);
        await flushPromises();
        expect(w.find('[data-test="apply-issue-move"]').exists()).toBe(false);
        expect(w.get('[data-test="issue-move-status"]').text()).toBe(PLANNER_MESSAGES.vi.issueMoveNone);
      });

      it('skips a destination term with an unknown verdict and offers the next verified term', async () => {
        const t3 = { year: 2026, number: 3 } as const;
        const { w } = await render({
          reports: [opened],
          routes: {
            [`GET /plans/${PLAN_ID}`]: plan([
              ...SAVED,
              { term: t3, placements: [] },
            ]),
          },
          previews: (terms) => {
            const to = termOf(terms, 'ZZ101')!;
            if (to.year === t2.year && to.number === t2.number) {
              return report({ issues: [issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term: t2, position: 1, courseCode: 'ZZ101' })] });
            }
            return report();
          },
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').text()).toContain('HK3 2026–2027');
      });

      it('offers a term when the course only takes along an unknown it already has', async () => {
        const unrecorded = (term: PlanTerm['term']) => issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term, position: 0, courseCode: 'ZZ101' });
        const { w } = await render({
          reports: [report({ issues: [misplaced(t1, 0), unrecorded(t1)] })],
          previews: (terms) => report({ issues: [unrecorded(termOf(terms, 'ZZ101')!)] }),
        });
        await checkMove(w);
        await flushPromises();
        expect(w.get('[data-test="apply-issue-move"]').text()).toContain('HK2 2026–2027');
      });
    });

    it('shows the plans as tabs, and copies the plan open into a new one, opened at once', async () => {
      const copy = plan(SAVED, { id: OTHER_ID, name: 'Thử: Kế hoạch thử' });
      let body: unknown;
      const { w, router } = await render({
        routes: {
          [`POST /plans/${PLAN_ID}/duplicate`]: (init: RequestInit) => ((body = sentBody(init)), Response.json(copy)),
          [`GET /plans/${OTHER_ID}`]: copy,
          [`GET /plans/${OTHER_ID}/issues`]: report(),
        },
      });
      const tabs = w.findAll('[data-test="plan-tab"]');
      expect(tabs.map((t) => [t.text(), t.attributes('aria-current') ?? null])).toEqual([
        ['Kế hoạch thử', 'page'],
        ['Kế hoạch khác', null],
      ]);
      expect(w.get('[data-test="what-if"]').text()).toBe('Thử trên bản sao');
      await w.get('[data-test="what-if"]').trigger('click');
      await flushPromises();
      expect(body).toEqual({ name: 'Thử: Kế hoạch thử' });
      expect(router.currentRoute.value.params.id).toBe(OTHER_ID);
    });

    it.each(['what-if', 'new-plan'])('says the saved-plan limit is reached from %s', async (action) => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const full = status(400, { statusCode: 400, code: 'plan_limit_reached', message: 'A student may keep at most 50 plans' });
      const { w } = await render({ routes: { [`POST /plans/${PLAN_ID}/duplicate`]: full, 'POST /plans': full } });
      await w.get(`[data-test="${action}"]`).trigger('click');
      await flushPromises();
      if (action === 'new-plan') {
        await w.get('dialog[open] input').setValue('Thử');
        await w.get('dialog[open] form').trigger('submit');
        await flushPromises();
        expect(w.get('dialog[open] [role="alert"]').text()).toBe(GENERATOR_MESSAGES.vi.planLimit);
      } else expect(useToast().message).toBe(GENERATOR_MESSAGES.vi.planLimit);
    });

    it('undoes the last change with the button or Ctrl+Z, and saves the board it puts back', async () => {
      const { w, sent } = await render();
      const undo = w.get('[data-test="undo"]');
      expect(undo.attributes('disabled')).toBeDefined();
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
      await flushPromises();
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101 ZZ102', 'HK2 2026–2027:']);
      expect(sent.at(-1)).toEqual(SAVED);
      expect(w.get('[data-test="announcer"]').text()).toBe('Đã hoàn tác: Đã chuyển ZZ101 tới HK2 2026–2027.');
      expect(w.get('[data-test="undo"]').attributes('disabled')).toBeDefined();

      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      const search = w.get('#course-search');
      search.element.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      await flushPromises();
      expect(rowCodes(w)[1]).toBe('HK2 2026–2027: ZZ101');
      await w.get('[data-test="undo"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w)[1]).toBe('HK2 2026–2027:');
    });

    it('goes back to the term it opened with in "Add to" when Undo takes the chosen term away', async () => {
      const { w, sent } = await render();
      await w.get('[data-test="add-ZZ201"]').trigger('click');
      await w.get('[data-test="add-row"]').trigger('click');
      await flushPromises();
      await chooseOption(w.get('[data-test="add-to"]'), 'HK3 2027–2028');
      await w.get('[data-test="undo"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="add-to"]').text()).toContain('HK1 2026–2027');
      await w.get('[data-test="add-ZZ201"]').trigger('click');
      await flushPromises();
      expect(sent.at(-1)!.find((t) => t.placements.some((p) => p.courseCode === 'ZZ201'))!.term).toEqual({ year: 2026, number: 1 });
    });

    it('shows the engine’s graduation status as it reports it, guesses no graduation term, and never calls an unknown a pass', async () => {
      const { w } = await render({
        reports: [
          report({
            terms: [{ term: t1, kind: 'main', credits: 8, caps: { min: 10, max: 22 } }],
            issues: [issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term: t1, position: 0, courseCode: 'ZZ101' })],
            coverage: { groups: [{ id: 'g-core', name: 'Kiến thức Computer Science (A): bắt buộc', nameEn: null, kind: 'compulsory', requiredCredits: 8, credits: 8, remainingCredits: 0, met: true }], combinedMinimums: [], totalRequired: 8, totalCredits: 8, totalRemaining: 0, graduation: 'done' },
          }),
        ],
      });
      const strip = w.get('[data-test="status-strip"]');
      expect(strip.get('[data-test="estimate"]').text()).toBe('Đủ các yêu cầu đã kiểm tra được1 mục chưa có dữ liệu để kiểm tra');
      expect(w.get('[data-test="coverage-group"] .v').text()).toBe('8/8 tín chỉ · Đủ');
      expect(strip.get('[data-test="save-state"]').text()).toBe('Đã lưu');
      expect(strip.get('[data-test="estimate"]').classes()).not.toContain('bad');
    });

    it('copies the plan for a what-if even when the list of plans could not be loaded', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const copy = plan(SAVED, { id: OTHER_ID, name: 'Thử: Kế hoạch thử' });
      let body: unknown;
      const { w, router } = await render({
        routes: {
          'GET /plans': status(500),
          [`POST /plans/${PLAN_ID}/duplicate`]: (init: RequestInit) => ((body = sentBody(init)), Response.json(copy)),
          [`GET /plans/${OTHER_ID}`]: copy,
          [`GET /plans/${OTHER_ID}/issues`]: report(),
        },
      });
      expect(w.findAll('[data-test="plan-tab"]')).toHaveLength(0);
      await w.get('[data-test="what-if"]').trigger('click');
      await flushPromises();
      expect(body).toEqual({ name: 'Thử: Kế hoạch thử' });
      expect(router.currentRoute.value.params.id).toBe(OTHER_ID);
    });

    it('says every checkable requirement is met when the engine says so and nothing is placed', async () => {
      const { w } = await render({
        routes: { [`GET /plans/${PLAN_ID}`]: plan([]) },
        reports: [report({ coverage: { groups: [], combinedMinimums: [], totalRequired: 20, totalCredits: 20, totalRemaining: 0, graduation: 'done' } })],
      });
      expect(w.get('[data-test="estimate"]').text()).toBe('Đủ các yêu cầu đã kiểm tra được');
      expect(w.get('[data-test="estimate"]').classes()).not.toContain('bad');
    });

    it('leaves Ctrl+Z to an editable element that has the focus', async () => {
      const { w } = await render();
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      const editable = document.createElement('div');
      editable.setAttribute('contenteditable', 'true');
      document.body.append(editable);
      const event = new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true });
      editable.dispatchEvent(event);
      await flushPromises();
      expect(event.defaultPrevented).toBe(false);
      expect(rowCodes(w)[1]).toBe('HK2 2026–2027: ZZ101');
      editable.remove();
    });

    it('leaves Ctrl+Z alone while a dialog is open', async () => {
      const { w, sent } = await render();
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      await w.get('[data-test="new-plan"]').trigger('click');
      await flushPromises();
      w.get('dialog[open] button').element.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
      await flushPromises();
      expect(rowCodes(w)[1]).toBe('HK2 2026–2027: ZZ101');
      expect(sent).toHaveLength(1);
    });

    it('forgets a change that could not be saved, so Undo goes back to a change that was kept', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      let fail = false;
      const { w, sent } = await render({
        routes: {
          [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
            const { terms } = sentBody(init) as { terms: PlanTerm[] };
            if (fail) return new Response(null, { status: 503 });
            sent.push(terms);
            return savedAnswer(terms);
          },
        },
      });
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      fail = true;
      await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);

      fail = false;
      await w.get('[data-test="undo"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="announcer"]').text()).toBe('Đã hoàn tác: Đã chuyển ZZ101 tới HK2 2026–2027.');
      expect(sent.at(-1)).toEqual(SAVED);
      expect(w.get('[data-test="undo"]').attributes('disabled')).toBeDefined();
    });

    it('opens one side panel at a time, and keeps the choice on the next visit', async () => {
      const first = await render();
      const toggle = first.w.get('[data-test="issues-toggle"]');
      const shown = (w: VueWrapper, id: string) => (w.get(id).element as HTMLElement).style.display !== 'none';
      expect(toggle.attributes('aria-expanded')).toBe('false');
      expect([shown(first.w, '#plan-courses'), shown(first.w, '#plan-check')]).toEqual([true, false]);
      expect(first.w.get('[data-test="issues-mini-count"]').text()).toBe('1');
      await toggle.trigger('click');
      expect(toggle.attributes('aria-expanded')).toBe('true');
      expect([shown(first.w, '#plan-courses'), shown(first.w, '#plan-check')]).toEqual([false, true]);
      expect(localStorage.getItem('oc-planner-rail')).toBe('check');
      first.w.unmount();

      const again = await render();
      expect(again.w.get('[data-test="issues-toggle"]').attributes('aria-expanded')).toBe('true');
      await again.w.get('[data-test="close-check"]').trigger('click');
      await flushPromises();
      expect([shown(again.w, '#plan-courses'), shown(again.w, '#plan-check')]).toEqual([false, false]);
      expect(document.activeElement).toBe(again.w.get('[data-test="issues-toggle"]').element);
      expect(localStorage.getItem('oc-planner-rail')).toBe('closed');
    });

    it('adds courses to the term whose own button was pressed', async () => {
      const { w, sent } = await render();
      await w.get('[data-test="close-courses"]').trigger('click');
      await w.get('[data-test="add-to-2026-3"]').trigger('click');
      await flushPromises();
      expect(document.activeElement?.id).toBe('course-search');
      expect(w.get('[data-test="courses-toggle"]').attributes('aria-expanded')).toBe('true');
      await w.get('[data-test="add-ZZ201"]').trigger('click');
      await flushPromises();
      expect(sent[0]!.at(-1)).toEqual({ term: { year: 2026, number: 3 }, placements: [course('ZZ201')] });
    });

    it('moves a refused course back and shakes it once it is there, and leaves the others still', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w } = await render({ routes: { [`PUT /plans/${PLAN_ID}/placements`]: status(400, { statusCode: 400, code: 'validation_failed', message: ['refused'] }) } });
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ101 ZZ102');
      vi.advanceTimersByTime(tokenMs('--dur-medium'));
      vi.useRealTimers();
      expect(tile(w, 'ZZ101').classes()).toContain('shake');
      expect(tile(w, 'ZZ102').classes()).not.toContain('shake');
    });

    it('asks the engine about each row when a course is dragged, and colours each row by its answer before the drop', async () => {
      const { w, previewed, previewRequests, sent } = await render({
        previews: (terms) => {
          const at = termOf(terms, 'ZZ201')!;
          const placed = terms.find((t) => t.term.year === at.year && t.term.number === at.number)!;
          const credits = placed.placements.length === 1 ? 3 : 11;
          return report({
            terms: terms.map((t) => ({ term: t.term, kind: 'main', credits: t === placed ? credits : 8, caps: { min: 10, max: 22 } })),
            issues: [
              issue({ code: 'prerequisite_not_met', kind: 'violation', term: t1, position: 1, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] }),
              ...(at.number === 2
                ? [issue({ code: 'not_offered', kind: 'violation', term: at, position: placed.placements.length - 1, courseCode: 'ZZ201', offeredTermNumbers: [1, 3], citation: 'QĐ 1175/QĐ-KHTN Điều 6.5' })]
                : []),
            ],
          });
        },
      });
      await press(w.get('[data-test="pool-ZZ201"]'));
      await hover(null);
      expect(previewRequests()).toBe(1);
      expect(previewed.map((terms) => `${termOf(terms, 'ZZ201')!.year}-${termOf(terms, 'ZZ201')!.number}`)).toEqual(['2026-1', '2026-2', '2026-3', '2027-1', '2027-2']);
      expect(sent).toHaveLength(0);

      expect(row(w, '2026-2').classes()).toContain('bad-drop');
      expect(w.find('[data-test="drop-reason"]').exists()).toBe(false);
      expect(row(w, '2027-2').classes()).toContain('bad-drop');
      expect(row(w, '2026-1').classes()).toContain('ok-drop');
      expect(row(w, '2026-1').classes()).toContain('ok-drop');

      await hover(row(w, '2026-1'));
      expect(row(w, '2026-1').find('[data-test="drop-reason"]').exists()).toBe(false);
      await hover(row(w, '2026-2'));
      expect(row(w, '2026-2').get('[data-test="placeholder"] [data-test="drop-reason"]').text()).toBe('ZZ201 không mở ở HK2; chỉ mở HK1, 3.');
      expect(row(w, '2026-2').get('[data-test="load-delta"]').text()).toBe('+3');
      expect(w.get('[data-test="issues-preview"]').text()).toBe('Xem trước: ZZ201 → HK2 2026–2027 · thêm 1 mục cần sửa' + 'Không mở ở học kỳ nàyZZ201 không mở ở HK2; chỉ mở HK1, 3.');

      vi.useFakeTimers({ toFake: ['setTimeout'] });
      await release();
      expect(rowCodes(w)[1]).toBe('HK2 2026–2027: ZZ201');
      vi.advanceTimersByTime(tokenMs('--dur-spring') - 1);
      expect(tile(w, 'ZZ201').classes()).not.toContain('shake');
      vi.advanceTimersByTime(1);
      vi.useRealTimers();
      expect(tile(w, 'ZZ201').classes()).toContain('shake');
      expect(w.find('.bad-drop').exists()).toBe(false);
      expect(w.find('[data-test="issues-preview"]').exists()).toBe(false);
    });

    it('previews the row a lifted tile would drop on, and says nothing about its own row', async () => {
      const { w, previewed } = await render({ previews: () => report({ issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: t2, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] })] }) });
      const zz102 = tile(w, 'ZZ102');
      await zz102.trigger('keydown', { key: ' ' });
      await flushPromises();
      expect(previewed).toHaveLength(4);
      expect(previewed[0]).toEqual([{ term: t1, placements: [course('ZZ101')] }, { term: t2, placements: [course('ZZ102')] }]);
      expect(row(w, '2026-1').find('[data-test="drop-reason"]').exists()).toBe(false);
      await zz102.trigger('keydown', { key: 'ArrowDown' });
      await flushPromises();
      expect(previewed).toHaveLength(4);
      expect(row(w, '2026-2').get('[data-test="drop-reason"]').text()).toBe('ZZ102 cần học xong ZZ101 ở một học kỳ trước.');
      await zz102.trigger('keydown', { key: 'Escape' });
      expect(w.find('[data-test="drop-reason"]').exists()).toBe(false);
    });

    it('says the term a lifted tile would move to together with that row’s drop reason (#247)', async () => {
      const { w } = await render({ previews: () => report({ issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: t2, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] })] }) });
      const zz102 = tile(w, 'ZZ102');
      const announcer = () => w.get('[data-test="announcer"]').text();
      const toTerm2 = 'ZZ102 sẽ chuyển tới HK2 2026–2027. ZZ102 cần học xong ZZ101 ở một học kỳ trước.';
      await zz102.trigger('keydown', { key: ' ' });
      await zz102.trigger('keydown', { key: 'ArrowDown' });
      await flushPromises();
      expect(announcer()).toBe(toTerm2);
      await zz102.trigger('keydown', { key: 'ArrowUp' });
      expect(announcer()).toBe('ZZ102 sẽ chuyển tới HK1 2026–2027.');
      await zz102.trigger('keydown', { key: 'ArrowDown' });
      expect(announcer()).toBe(toTerm2);
    });

    it('calls an unknown "not checked", names a new violation in another term, and draws the load the drop would make', async () => {
      const t3 = { year: 2026, number: 3 };
      const { w } = await render({
        previews: (terms) => {
          const at = termOf(terms, 'ZZ201')!;
          const loads = terms.map((t) => ({ term: t.term, kind: 'main' as const, credits: t.term.number === at.number && t.term.year === at.year ? (at.number === 1 ? 11 : 3) : 8, caps: { min: 10, max: 22 } }));
          if (at.number === 2) return report({ terms: loads, issues: [issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term: at, position: 0, courseCode: 'ZZ201' })] });
          if (at.number === 3) return report({ terms: loads, issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: t1, position: 0, courseCode: 'ZZ101', missingCourseCodes: ['ZZ100'] })] });
          return report({ terms: loads });
        },
      });
      await press(w.get('[data-test="pool-ZZ201"]'));
      await hover(null);
      expect(row(w, '2026-2').classes()).toContain('unknown-drop');
      expect(row(w, '2026-2').classes()).not.toContain('ok-drop');
      expect(row(w, `${t3.year}-${t3.number}`).classes()).toContain('bad-drop');
      await hover(row(w, '2026-2'));
      expect(row(w, '2026-2').get('[data-test="drop-reason"]').text()).toBe('Chưa kiểm tra được: ZZ201: chưa ghi nhận học kỳ mở môn.');

      await hover(row(w, '2026-1'));
      expect(row(w, '2026-1').get('[data-test="load-delta"]').text()).toBe('+3');
      const cap = row(w, '2026-1').get('.cap');
      expect(cap.classes()).toContain('preview');
      expect(cap.findAll('.progress-part')).toHaveLength(2);
      expect(cap.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('11');

      await hover(row(w, '2026-3'));
      expect(row(w, '2026-3').get('[data-test="drop-reason"]').text()).toBe('ZZ101 cần học xong ZZ100 ở một học kỳ trước.');
      expect(w.findAll('[data-test="preview-new"]').map((n) => n.text())).toEqual(['Thiếu môn tiên quyếtZZ101 cần học xong ZZ100 ở một học kỳ trước.']);
      await release();
    });

    it('ignores a drag preview that answers after the drag it was for has ended', async () => {
      const answers = held();
      const { w } = await render({ routes: { [`POST /plans/${PLAN_ID}/issues/drops`]: () => answers.respond() } });
      await press(w.get('[data-test="pool-ZZ201"]'));
      await hover(null);
      expect(row(w, '2026-2').classes()).toContain('checking');
      await release();
      await press(w.get('[data-test="pool-ZZ414"]'));
      await hover(null);
      answers.answer(Response.json({ reports: [{ term: t2, issues: report({ issues: [issue({ code: 'not_offered', kind: 'violation', term: t2, position: 0, courseCode: 'ZZ201', offeredTermNumbers: [1] })] }) }] }));
      await flushPromises();
      expect(w.find('.bad-drop').exists()).toBe(false);
      expect(row(w, '2026-2').classes()).toContain('checking');
      expect(w.findAll('[data-test="drop-reason"]').some((r) => r.text().includes('ZZ201'))).toBe(false);
      await release();
    });

    it('shows a saved current-term course in progress once and keeps its placement when saving other changes', async () => {
      const audit = degreeAudit({
        terms: [{ ...degreeAudit().terms[0]!, term: t1, inProgressCourseCodes: ['ZZ101'] }],
      });
      const { w, sent } = await render({ routes: { 'GET /users/me/audit': audit } });
      const current = row(w, '2026-1');

      expect(current.findAll('.ptile .course-code').map((code) => code.text())).toEqual(['ZZ101', 'ZZ102']);
      const inProgress = current.get('[data-test="now-ZZ101"]');
      expect(inProgress.classes()).toContain('locked');
      expect(inProgress.find('button').exists()).toBe(false);
      expect(current.find('[data-test="tile-ZZ101"]').exists()).toBe(false);

      await tile(w, 'ZZ102').get('[data-test="remove"]').trigger('click');
      await flushPromises();
      expect(sent).toEqual([[{ term: t1, placements: [course('ZZ101')] }]]);
      expect(document.activeElement).toBe(current.get('h3').element);
    });

    it('takes the student to the locked tile for an issue on a saved in-progress course', async () => {
      const audit = degreeAudit({
        terms: [{ ...degreeAudit().terms[0]!, term: t1, inProgressCourseCodes: ['ZZ101'] }],
      });
      const check = report({
        issues: [issue({ code: 'not_offered', kind: 'violation', term: t1, position: 0, courseCode: 'ZZ101', offeredTermNumbers: [2] })],
      });
      const { w } = await render({ routes: { 'GET /users/me/audit': audit }, reports: [check] });
      const lockedTile = w.get('[data-test="now-ZZ101"]');

      await w.get('[data-test="issue-violation"] [data-test="go-to"]').trigger('click');
      await flushPromises();

      expect(document.activeElement).toBe(lockedTile.element);
      expect(lockedTile.classes()).toContain('flash');
      expect(lockedTile.get('[data-state="notOffered"]').text()).toBe('Mở HK2');
      expect(lockedTile.attributes('tabindex')).toBe('-1');
      expect(lockedTile.find('button').exists()).toBe(false);
    });

    it('focuses the next editable tile after removing a course beside a locked placement', async () => {
      const audit = degreeAudit({
        terms: [{ ...degreeAudit().terms[0]!, term: t1, inProgressCourseCodes: ['ZZ101'] }],
      });
      const { w } = await render({
        routes: {
          'GET /users/me/audit': audit,
          [`GET /plans/${PLAN_ID}`]: plan([{ term: t1, placements: [course('ZZ102'), course('ZZ101'), course('ZZ201')] }]),
        },
        reports: [report()],
      });
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      await tile(w, 'ZZ102').get('[data-test="remove"]').trigger('click');
      await flushPromises();

      expect(document.activeElement).toBe(tile(w, 'ZZ201').element);
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    });

    it('shows the terms taken, the courses in progress now (locked), and keeps passed courses behind Retake and the search, marked', async () => {
      const audit = {
        credits: { accumulated: 9, towardTotal: 8, inProgressTowardTotal: 4, totalRequired: 20, remaining: 12, yearLevel: 1 },
        terms: [
          { term: { year: 2025, number: 1 }, cumulativeAccumulatedCredits: 4, cumulativeTowardTotal: 4, inProgressCourseCodes: [], attempts: [{ code: 'ZZ414', passed: true }] },
          { term: { year: 2025, number: 2 }, cumulativeAccumulatedCredits: 9, cumulativeTowardTotal: 8, inProgressCourseCodes: [], attempts: [{ code: 'ZZ102', passed: false }] },
          { term: t1, cumulativeAccumulatedCredits: 9, cumulativeTowardTotal: 8, inProgressCourseCodes: ['ZZ201'], attempts: [{ code: 'ZZ201', passed: false }] },
        ],
        groups: [
          {
            courses: [
              { code: 'ZZ414', nameVi: 'Học máy thử', nameEn: null, credits: 4, status: 'passed', grade: 4.6 },
              { code: 'ZZ201', nameVi: 'Giải thuật thử', nameEn: null, credits: 3, status: 'in_progress', grade: null },
              { code: 'ZZ102', nameVi: 'Cấu trúc thử', nameEn: null, credits: 4, status: 'failed', grade: 3.5 },
            ],
          },
        ],
      };
      const { w } = await render({ routes: { 'GET /users/me/audit': audit } });
      const past = w.get('[data-test="past"]');
      expect(past.text()).toBe('Đã học1 môn9 tín chỉ tích lũy, 8 tính vào tốt nghiệpZZ414Đã đạt 4,6');
      expect(row(w, '2026-1').get('[data-test="current"]').text()).toBe('Hiện tại');
      expect(row(w, '2026-1').get('[data-test="now-ZZ201"]').text()).toBe('ZZ201Cốt lõi3 tín chỉGiải thuật thửĐang học');
      expect(row(w, '2026-1').find('[data-test="now-ZZ201"]').attributes('draggable')).toBeUndefined();
      expect(row(w, '2026-2').find('[data-test="current"]').exists()).toBe(false);
      expect(w.findAll('.pcourse:not(.slot)')).toHaveLength(0);
      expect(w.get('[data-test="courses-count"]').text()).toBe('0');
      await chooseOption(w.get('[data-test="pool-group"]'), 'Học lại1 môn');
      expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toEqual(['ZZ414']);
      expect(w.get('[data-test="pool-ZZ414"] [data-state="passed"]').text()).toBe('Đã đạt 4,6');
      await chooseOption(w.get('[data-test="pool-group"]'), 'Mọi nhóm');
      await w.get('#course-search').setValue('ZZ414');
      expect(w.find('[data-test="pool-ZZ414"]').exists()).toBe(true);
      expect(w.get('[data-test="add-ZZ414"]').attributes('aria-label')).toContain('Học lại ZZ414');
      expect(tile(w, 'ZZ102').get('[data-test="tile-taken"]').text()).toBe('Lần trước 3,5 điểm');
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await past.get('[data-test="past-ZZ414"]').trigger('click');
      await vi.waitFor(() => expect(w.vm.$router.currentRoute.value).toMatchObject({ name: 'explorer', query: { course: 'ZZ414' } }));
      await flushPromises();
    });

    it('counts in the Taken strip only the credits and courses of the terms it names', async () => {
      const audit = {
        credits: { accumulated: 17, towardTotal: 17, inProgressTowardTotal: 0, totalRequired: 20, remaining: 3, yearLevel: 1 },
        terms: [
          { term: { year: 2025, number: 1 }, cumulativeAccumulatedCredits: 4, cumulativeTowardTotal: 4, inProgressCourseCodes: [], attempts: [{ code: 'ZZ414', passed: true }] },
          { term: { year: 2025, number: 2 }, cumulativeAccumulatedCredits: 9, cumulativeTowardTotal: 8, inProgressCourseCodes: [], attempts: [{ code: 'ZZ102', passed: true }] },
          { term: t1, cumulativeAccumulatedCredits: 13, inProgressCourseCodes: [], attempts: [{ code: 'ZZ300', passed: true }] },
          { term: { year: 2026, number: 2 }, cumulativeAccumulatedCredits: 17, inProgressCourseCodes: [], attempts: [{ code: 'ZZ500', passed: true }] },
        ],
        groups: [
          {
            courses: [
              { code: 'ZZ414', nameVi: 'Học máy thử', nameEn: null, credits: 4, status: 'passed', grade: 4.6 },
              { code: 'ZZ102', nameVi: 'Cấu trúc thử', nameEn: null, credits: 5, status: 'passed', grade: 7 },
              { code: 'ZZ300', nameVi: 'Đồ án thử', nameEn: null, credits: 4, status: 'passed', grade: 8 },
              { code: 'ZZ500', nameVi: 'Khóa luận thử', nameEn: null, credits: 4, status: 'passed', grade: 9 },
            ],
          },
        ],
      };
      const { w } = await render({ routes: { 'GET /users/me/audit': audit } });
      expect(w.get('[data-test="past"]').text()).toBe('Đã học2 môn9 tín chỉ tích lũy, 8 tính vào tốt nghiệpZZ414Đã đạt 4,6ZZ102Đã đạt 7,0');
    });

    it('labels each tile with its group, names the problem on one with a violation, and filters the tray by group', async () => {
      const { w } = await render();
      expect(tile(w, 'ZZ101').get('[data-test="tile-group"]').text()).toBe('Kiến thức Computer Science (A): bắt buộc');
      expect(tile(w, 'ZZ101').find('[data-state="planned"]').exists()).toBe(true);
      expect(tile(w, 'ZZ102').get('[data-state="needs"]').text()).toBe('Cần ZZ101');
      expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toEqual(['ZZ201', 'ZZ414']);
      await chooseOption(w.get('[data-test="pool-group"]'), 'Tự chọn Computer Science (C)');
      expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toEqual(['ZZ414']);
      await chooseOption(w.get('[data-test="pool-group"]'), 'Mọi nhóm');
      expect(w.findAll('.pcourse:not(.slot) .course-code').map((k) => k.text())).toEqual(['ZZ201', 'ZZ414']);
    });

    it('holds a slot for an elective group at the credits most of its courses carry', async () => {
      const { w, sent } = await render();
      expect(w.findAll('[data-test="slot-offer"]').map((s) => s.text())).toEqual(['Tự chọnTự chọn4 tín chỉTự chọn Computer Science (C)Chọn môn']);
      await w.get('[data-test="add-slot"]').trigger('click');
      await flushPromises();
      expect(sent[0]![0]).toEqual({ term: t1, placements: [course('ZZ101'), course('ZZ102'), { kind: 'slot', courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 4 }] });
      expect(tile(w, 'slot').text()).toContain('Chọn môn');
    });
  });

  describe('lock, plans tabs and the page staying put (UC-05 A6)', () => {
    beforeEach(() => localStorage.clear());

    it('locks the plan against changes, for this plan, until it is unlocked', async () => {
      const { w, sent } = await render();
      const lock = w.get('[data-test="lock"]');
      await lock.trigger('click');
      expect(lock.text()).toBe('Mở khóa');
      expect(w.get('[data-test="locked-note"]').text()).toBe('Lộ trình đang khóa.');
      await press(tile(w, 'ZZ101'));
      await hover(row(w, '2026-2'));
      await release();
      await tile(w, 'ZZ101').trigger('keydown', { key: 'Delete' });
      await w.get('[data-test="add-row"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w)[0]).toBe('HK1 2026–2027: ZZ101 ZZ102');
      expect(rowCodes(w)).toHaveLength(5);
      expect(sent).toHaveLength(0);
      expect(w.get('[data-test="undo"]').attributes('disabled')).toBeDefined();
      wrapper!.unmount();
      const again = await render();
      expect(again.w.get('[data-test="lock"]').text()).toBe('Mở khóa');
      await again.w.get('[data-test="lock"]').trigger('click');
      await tile(again.w, 'ZZ101').trigger('keydown', { key: 'Delete' });
      await flushPromises();
      expect(rowCodes(again.w)[0]).toBe('HK1 2026–2027: ZZ102');
    });

    it('keeps the page where it is when a course is removed: focus goes to the course beside it, without scrolling', async () => {
      const { w } = await render();
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      await tile(w, 'ZZ101').get('[data-test="remove"]').trigger('click');
      await flushPromises();
      expect(document.activeElement).toBe(tile(w, 'ZZ102').element);
      expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    });

    it('asks again for a row whose preview failed when the pointer comes over it', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      let busy = true;
      const { w, previewed } = await render({ previews: () => (busy ? 503 : report()) });
      await press(w.get('[data-test="pool-ZZ201"]'));
      await hover(null);
      expect(row(w, '2026-2').classes()).toContain('failed-drop');
      const first = previewed.length;
      busy = false;
      await hover(row(w, '2026-2'));
      await flushPromises();
      expect(previewed.length).toBe(first + 1);
      expect(row(w, '2026-2').classes()).toContain('ok-drop');
      await release();
    });

    const DROP_PREVIEW_WINDOW_MS = 60_000;

    it.each([
      ['the wait its Retry-After names', { 'Retry-After': '20' }, 20_000],
      ['a minute, the window of its limit, when it names none', {}, DROP_PREVIEW_WINDOW_MS],
    ])('waits out a refused drag preview for %s: no failed row, no request and nothing logged until then (#638)', async (_, headers, waitMs) => {
      let refused = true;
      const { w, previewRequests } = await render({ previews: () => (refused ? new Response(null, { status: 429, headers }) : report()) });
      const errors = vi.spyOn(console, 'error');
      vi.useFakeTimers({ toFake: ['Date'] });
      await press(w.get('[data-test="pool-ZZ201"]'));
      await hover(null);
      expect(previewRequests()).toBe(1);
      expect(w.findAll('.trow.failed-drop, .trow.checking')).toHaveLength(0);
      expect(errors).not.toHaveBeenCalled();

      refused = false;
      await hover(row(w, '2026-2'));
      vi.advanceTimersByTime(waitMs - 1);
      await hover(row(w, '2026-3'));
      expect(previewRequests()).toBe(1);

      vi.advanceTimersByTime(1);
      await hover(row(w, '2026-2'));
      expect(previewRequests()).toBe(2);
      expect(row(w, '2026-2').classes()).toContain('ok-drop');
      await release();
    });

    it('makes a new plan from the tabs, named in a dialog, on the curriculum of the plan open', async () => {
      const made = plan([], { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', name: 'Thử nhẹ' });
      let body: unknown;
      const { w, router } = await render({
        routes: {
          'POST /plans': (init: RequestInit) => ((body = sentBody(init)), Response.json(made, { status: 201 })),
          [`GET /plans/${made.id}`]: made,
          [`GET /plans/${made.id}/issues`]: report(),
        },
      });
      await w.get('[data-test="new-plan"]').trigger('click');
      await flushPromises();
      const dialog = w.get('dialog[open]');
      await dialog.get('input').setValue('Thử nhẹ');
      await dialog.get('form').trigger('submit');
      await flushPromises();
      expect(body).toEqual({ name: 'Thử nhẹ', programCode: 'APCS', cohortYear: 2024 });
      expect(router.currentRoute.value.params.id).toBe(made.id);
    });

    it('deletes the plan open from the trash button beside its tab, after asking, then opens another', async () => {
      let deleted = false;
      const other = plan([], { id: OTHER_ID, name: 'Kế hoạch khác' });
      const { w, router } = await render({
        routes: {
          [`DELETE /plans/${PLAN_ID}`]: () => ((deleted = true), new Response(null, { status: 204 })),
          [`GET /plans/${OTHER_ID}`]: other,
          [`GET /plans/${OTHER_ID}/issues`]: report(),
        },
      });
      expect(w.findAll('[data-test="delete-plan"]')).toHaveLength(1);
      await w.get('[data-test="delete-plan"]').trigger('click');
      await flushPromises();
      expect(w.get('dialog[open] [data-test="delete-name"]').text()).toBe('Kế hoạch thử');
      expect(deleted).toBe(false);
      await w.get('[data-test="confirm-delete"]').trigger('click');
      await flushPromises();
      expect(deleted).toBe(true);
      expect(router.currentRoute.value.params.id).toBe(OTHER_ID);
      expect(w.get('[data-test="back-to-list"]').attributes('href')).toBe('/plans/all');
    });
  });

  describe('save reconciliation, navigation guards, term cap and ARIA isolation', () => {
    it('marks saveState as session-expired ("Hết phiên, chưa lưu"), warns via toast, and shows neither save-error nor any dead Retry button on 401 (#137)', async () => {
      const { w } = await render({ routes: { [`PUT /plans/${PLAN_ID}/placements`]: status(401) } });
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(useAuth().signedIn).toBe(false);
      expect(w.get('[data-test="save-state"]').text()).toBe('Hết phiên, chưa lưu');
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(w.find('[data-test="issues-failed"]').exists()).toBe(false);
      expect(useToast().message).toBe('Phiên đăng nhập đã hết, thay đổi vừa rồi chưa được lưu. Đăng nhập lại để tiếp tục.');
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101 ZZ102', 'HK2 2026–2027:']);
      wrapper!.unmount();

      const afterPreview401 = await render({
        routes: {
          [`POST /plans/${PLAN_ID}/issues/drops`]: status(401),
        },
      });
      await press(tile(afterPreview401.w, 'ZZ101'));
      await hover(row(afterPreview401.w, '2026-2'));
      await flushPromises();
      expect(useAuth().signedIn).toBe(false);
      expect(row(afterPreview401.w, '2026-2').find('[data-test="drop-reason"]').exists()).toBe(false);
      await release();
      await flushPromises();
      expect(afterPreview401.w.get('[data-test="save-state"]').text()).toBe('Hết phiên, chưa lưu');
      expect(afterPreview401.w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(afterPreview401.w.find('[data-test="issues-failed"]').exists()).toBe(false);
      expect(useToast().message).toBe('Phiên đăng nhập đã hết, thay đổi vừa rồi chưa được lưu. Đăng nhập lại để tiếp tục.');
      expect(rowCodes(afterPreview401.w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ101 ZZ102', 'HK2 2026–2027:']);
    });

    it('reconciles a lost save response via fetchPlan when a network error or 5xx occurs after the server committed (#138)', async () => {
      let currentTerms: PlanTerm[] = SAVED;
      let mode: 'network' | '504' = 'network';
      const { w, checks } = await render({
        routes: {
          [`GET /plans/${PLAN_ID}`]: () => Response.json(plan(currentTerms)),
          [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
            currentTerms = (sentBody(init) as { terms: PlanTerm[] }).terms;
            if (mode === 'network') return Promise.reject(new TypeError('Failed to fetch'));
            return new Response(null, { status: 504 });
          },
        },
      });
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027: ZZ102', 'HK2 2026–2027: ZZ101']);
      expect(w.get('[data-test="save-state"]').text()).toBe('Đã lưu');
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(checks()).toBe(2);

      mode = '504';
      await tile(w, 'ZZ102').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(rowCodes(w).slice(0, 2)).toEqual(['HK1 2026–2027:', 'HK2 2026–2027: ZZ101 ZZ102']);
      expect(w.get('[data-test="save-state"]').text()).toBe('Đã lưu');
      expect(w.find('[data-test="save-error"]').exists()).toBe(false);
      expect(checks()).toBe(3);
    });

    it('blocks route leave, tab actions and window unload while a save is in flight', async () => {
      const puts = held();
      const { w, router, sent } = await render({
        routes: {
          'GET /plans': { plans: [listItem(), listItem({ id: OTHER_ID, name: 'Kế hoạch khác' })] },
          [`GET /plans/${OTHER_ID}`]: plan([], { id: OTHER_ID }),
          [`GET /plans/${OTHER_ID}/issues`]: report(),
          [`PUT /plans/${PLAN_ID}/placements`]: (init: RequestInit) => {
            sent.push((sentBody(init) as { terms: PlanTerm[] }).terms);
            return puts.respond();
          },
        },
      });
      await tile(w, 'ZZ101').get('[data-test="later"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="save-state"]').text()).toBe('Đang lưu…');

      await router.push('/plans/all');
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${PLAN_ID}`);

      await router.push(`/plans/${OTHER_ID}`);
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${PLAN_ID}`);

      const otherTab = w.findAll('[data-test="plan-tab"]')[1]!;
      expect(otherTab.attributes('aria-disabled')).toBe('true');
      await otherTab.trigger('click');
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${PLAN_ID}`);
      expect(w.get('[data-test="new-plan"]').attributes('aria-disabled')).toBe('true');
      expect(w.get('[data-test="delete-plan"]').attributes('aria-disabled')).toBe('true');
      expect(w.get('[data-test="what-if"]').attributes('aria-disabled')).toBe('true');

      const savingUnload = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(savingUnload);
      expect(savingUnload.defaultPrevented).toBe(true);

      puts.answer(savedAnswer(sent[0]!));
      await flushPromises();
      expect(w.get('[data-test="save-state"]').text()).toBe('Đã lưu');

      const idleUnload = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(idleUnload);
      expect(idleUnload.defaultPrevented).toBe(false);

      await router.push(`/plans/${OTHER_ID}`);
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${OTHER_ID}`);

      await router.push('/plans/all');
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe('/plans/all');
    });

    it('caps + Add Term at 30 terms and slices previewAll targets to 30', async () => {
      const { w } = await render();
      while (w.findAll('.trow').length < PLAN_TERM_CAP) {
        await w.get('[data-test="add-row"]').trigger('click');
      }
      expect(w.findAll('.trow')).toHaveLength(PLAN_TERM_CAP);
      expect(w.get('[data-test="add-row"]').attributes('disabled')).toBeDefined();
      await w.get('[data-test="add-row"]').trigger('click');
      expect(w.findAll('.trow')).toHaveLength(PLAN_TERM_CAP);
      wrapper!.unmount();

      let sentTargets: PlanTerm['term'][] = [];
      const wideSaved: PlanTerm[] = [
        { term: { year: 2026, number: 1 }, placements: [course('ZZ101')] },
        { term: { year: 2037, number: 1 }, placements: [course('ZZ102')] },
      ];
      const wide = await render({
        routes: {
          [`GET /plans/${PLAN_ID}`]: plan(wideSaved),
          [`POST /plans/${PLAN_ID}/issues/drops`]: (init: RequestInit) => {
            const { targets } = sentBody(init) as { targets: PlanTerm['term'][] };
            sentTargets = targets;
            return Response.json({ reports: targets.map((term) => ({ term, issues: report() })) });
          },
        },
      });
      expect(wide.w.findAll('.trow').length).toBeGreaterThan(PLAN_TERM_CAP);
      expect(wide.w.get('[data-test="add-row"]').attributes('disabled')).toBeDefined();
      await press(wide.w.get('[data-test="pool-ZZ201"]'));
      await hover(null);
      expect(sentTargets).toHaveLength(PLAN_TERM_CAP);
      await release();
    });

    it('uses a non-label wrapper for SelectMenu and omits draggable ARIA on pool items and locked tiles', async () => {
      const { w } = await render();
      const addTo = w.get('[data-test="add-to"]');
      expect(addTo.attributes('aria-label')).toBe('Thêm vào');
      expect(addTo.element.closest('label')).toBeNull();
      expect(addTo.element.closest('.field.add-to')?.querySelector('.label')?.textContent).toBe('Thêm vào');

      expect(w.get('[data-test="pool-ZZ201"]').attributes('aria-roledescription')).toBeUndefined();
      expect(w.get('[data-test="slot-offer"]').attributes('aria-roledescription')).toBeUndefined();

      expect(tile(w, 'ZZ101').attributes('tabindex')).toBe('0');
      expect(tile(w, 'ZZ101').attributes('aria-roledescription')).toBe('draggable');

      await w.get('[data-test="lock"]').trigger('click');
      expect(tile(w, 'ZZ101').attributes('tabindex')).toBeUndefined();
      expect(tile(w, 'ZZ101').attributes('aria-roledescription')).toBeUndefined();
    });

    it('opens SharePlanDialog from the Share button in header actions (F9, UC-09)', async () => {
      const shareToken = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';
      const { w } = await render({
        routes: {
          [`GET /plans/${PLAN_ID}/share`]: { share: null },
          [`PUT /plans/${PLAN_ID}/share`]: () =>
            Response.json({ token: shareToken, showName: false, showTranscriptChecks: false, createdAt: '2026-11-25T10:00:00.000Z' }),
        },
      });
      await w.get('[data-test="share-plan"]').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="share-dialog"]').attributes('open')).toBeDefined();
      await w.get('[data-test="create-share-link"]').trigger('click');
      await flushPromises();
      expect((w.get('[data-test="share-url"]').element as HTMLInputElement).value).toBe(`${window.location.origin}/shared/${shareToken}`);
      await w.get('[data-test="share-dialog"] .dialog-close').trigger('click');
      await flushPromises();
      expect(w.get('[data-test="share-dialog"]').attributes('open')).toBeUndefined();
    });
  });
});
