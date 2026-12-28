import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CourseCoverage, DegreeAudit, GraduationConditionKind, GroupCoverage } from './api.js';
import { useAuth } from '../auth/store.js';
import { useLocale } from '../locale.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import AuditView from './AuditView.vue';
import { COMBINED, course, degreeAudit, emptyAudit, group, GROUP_A, GROUP_C, GROUP_MATH } from './testing/fixtures.js';
import { AUDIT_MESSAGES } from './messages.js';

let wrapper: VueWrapper | undefined;
const ORIGINAL_SCROLL = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');

async function render(answer: unknown = degreeAudit(), path = '/audit', errorHandler?: (error: unknown) => void) {
  const fetch = mockApi({ 'GET /users/me/audit': answer });
  const app = await setup(path);
  wrapper = mount(AuditView, { global: { plugins: [app.pinia, app.router], config: errorHandler ? { errorHandler } : {} }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch };
}

const section = (w: VueWrapper, id: string) => w.get(`#group-${id}`);
const rowsOf = (w: VueWrapper, id: string) =>
  section(w, id)
    .findAll('tbody tr')
    .map((tr) => tr.findAll('td').map((td) => td.text().replace(/\s+/g, ' ')));

describe('AuditView (F3, ADR 0013)', () => {
  it('shows every group with its courses, credits and status as the API reports them', async () => {
    const { w } = await render();
    expect(w.findAll('[data-test="group"] h2').map((h) => h.text())).toEqual([
      'Kiến thức Computer Science (A): bắt buộc',
      'Kiến thức Math',
      'Tự chọn Computer Science (C)',
    ]);
    expect(section(w, GROUP_A).text()).toContain('Bắt buộc · 4 / 8 TC');
    expect(section(w, GROUP_A).get('[data-test="group-state"]').text()).toBe('○ Chưa đạt');
    expect(rowsOf(w, GROUP_A)).toEqual([
      ['ZZ201', 'Học phần thử ZZ201', '4', 'Đã đạt', '8'],
      ['ZZ202', 'Học phần thử ZZ202', '4', 'Chưa đạt', '4,5'],
    ]);
    expect(rowsOf(w, GROUP_MATH)).toEqual([
      ['ZZ101', 'Học phần thử ZZ101', '4', 'Đã đạt', 'Miễn'],
      ['ZZ090', 'Học phần thử ZZ090 Ngoài tổng TC Không tính ĐTB', '1', 'Đã đạt', 'Đạt'],
    ]);
    expect(section(w, GROUP_MATH).get('[data-test="group-state"]').text()).toBe('✓ Đã đạt');
  });

  it('says what each group is missing, with the clause it cites', async () => {
    const { w } = await render();
    const missing = section(w, GROUP_A).get('[data-test="missing"]').text();
    expect(missing).toContain('Còn thiếu: 4 TC');
    expect(missing).toContain('Chưa đạt: ZZ202');
    expect(missing).toContain('Căn cứ: QĐ 1175/QĐ-KHTN Điều 17.3.b');
    expect(section(w, GROUP_MATH).get('[data-test="missing"]').text()).toContain(AUDIT_MESSAGES.vi.nothingMissing);
  });

  it('says when what a group lacks is all in progress, never "0 TC" missing', async () => {
    const groups = [group(GROUP_A, 'Kiến thức Computer Science (A): tự chọn', { kind: 'elective', passedCredits: 4, inProgressCredits: 4, remainingCredits: 0 })];
    const { w } = await render(degreeAudit({ groups }));
    const missing = section(w, GROUP_A).get('[data-test="missing"]').text();
    expect(missing).toContain('Còn thiếu: chờ kết quả 4 TC đang học');
    expect(missing).not.toContain('0 TC');
  });

  it('splits the courses a compulsory group still needs by their status, never calling one in progress "chưa đạt"', async () => {
    const groups = [
      group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', {
        passedCredits: 4,
        inProgressCredits: 4,
        remainingCredits: 0,
        courses: [
          course('ZZ201', { status: 'passed', result: 'graded', grade: 8 }),
          course('ZZ202', { status: 'failed', result: 'graded', grade: 4 }),
          course('ZZ203'),
          course('ZZ204', { status: 'in_progress', result: 'in_progress' }),
          course('ZZ205'),
        ],
      }),
    ];
    const { w } = await render(degreeAudit({ groups }));
    const missing = section(w, GROUP_A).get('[data-test="missing"]').text();
    expect(missing).toContain('Còn thiếu: chờ kết quả 4 TC đang học · Chưa học: ZZ203, ZZ205 · Chưa đạt: ZZ202 · Đang học: ZZ204');
    expect(missing).not.toContain('0 TC');
  });

  it('names a course that still blocks the group though it counts in another one', async () => {
    const groups = [
      group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', {
        passedCredits: 4,
        remainingCredits: 4,
        courses: [course('ZZ201', { status: 'passed', result: 'graded', grade: 8 }), course('ZZ210', { status: 'in_progress', result: 'in_progress', countedInGroupId: GROUP_MATH })],
      }),
      group(GROUP_MATH, 'Kiến thức Math', { courses: [course('ZZ210', { status: 'in_progress', result: 'in_progress' })], inProgressCredits: 4, remainingCredits: 4 }),
    ];
    const { w } = await render(degreeAudit({ groups }));
    expect(section(w, GROUP_A).get('[data-test="missing"]').text()).toContain('Đang học: ZZ210');
    expect(rowsOf(w, GROUP_A)[1]).toEqual(['ZZ210', 'Học phần thử ZZ210', '4', 'Đang học · Tính ở nhóm Kiến thức Math', '–']);
  });

  it('shows a group without a minimum of its own under its combined minimum, never as 0 / 0', async () => {
    const { w } = await render();
    const elective = section(w, GROUP_C);
    expect(elective.text()).toContain('Tự chọn · Không có tối thiểu riêng · tính trong Kiến thức tự chọn · 4 TC đang học');
    expect(elective.text()).not.toMatch(/\/ 0/);
    expect(elective.get('[data-test="group-state"]').text()).toBe(AUDIT_MESSAGES.vi.byCombined);
    expect(elective.get('[data-test="missing"]').text()).toBe('Còn thiếu: xem Kiến thức tự chọn');
    expect(elective.text()).not.toContain('✓');
    expect(elective.text()).not.toContain('Không còn thiếu gì');
    expect(rowsOf(w, GROUP_C)).toEqual([['ZZ414', 'Học phần thử ZZ414', '4', 'Đang học', '–']]);
    const combined = w.get(`#combined-${COMBINED}`);
    expect(combined.text()).toContain('0 / 12 TC · 4 TC đang học · Còn thiếu: 8 TC');
    expect(combined.text()).toContain('Gồm: Tự chọn Computer Science (C)');
    expect(combined.text()).toContain('Ghi chú thử của khối tự chọn.');
  });

  it('never says a combined minimum not met is missing 0 credits', async () => {
    const base = degreeAudit();
    const combinedMinimums = [{ ...base.combinedMinimums[0]!, credits: 0, inProgressCredits: 12, remainingCredits: 0, met: false }];
    const { w } = await render(degreeAudit({ combinedMinimums }));
    const combined = w.get(`#combined-${COMBINED}`);
    expect(combined.text()).toContain('0 / 12 TC · 12 TC đang học');
    expect(combined.text()).toContain('○ Chưa đạt');
    expect(combined.text()).not.toContain(AUDIT_MESSAGES.vi.missing);
    expect(combined.text()).toContain('Căn cứ: QĐ 1175/QĐ-KHTN Điều 17.3.b');
  });

  it('names the group a course counts in, and the group surplus credits go to', async () => {
    const base = degreeAudit();
    const groups = [
      group(GROUP_A, 'Kiến thức Computer Science (A): tự chọn', {
        kind: 'elective',
        requiredCredits: 4,
        passedCredits: 8,
        remainingCredits: 0,
        overflowOutCredits: 4,
        overflowToGroupId: GROUP_C,
        met: true,
        courses: [course('ZZ301', { status: 'passed', result: 'graded', grade: 7 }), course('ZZ302', { status: 'passed', result: 'graded', grade: 7 })],
      }),
      group(GROUP_C, 'Tự chọn Computer Science (C)', {
        kind: 'elective',
        requiredCredits: null,
        remainingCredits: null,
        overflowInCredits: 4,
        met: true,
        courses: [course('ZZ301', { status: 'counted_in_other_group', result: 'graded', grade: 7, countedInGroupId: GROUP_A })],
      }),
    ];
    const met = [{ id: `group:${GROUP_A}`, kind: 'requirement_group' as const, subjectId: GROUP_A, description: 'Requirement group "Kiến thức Computer Science (A): tự chọn"', citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b', status: 'met' as const }];
    const { w } = await render(degreeAudit({ groups, graduation: { ...base.graduation, unmet: [], met } }));
    expect(section(w, GROUP_A).get('[data-test="group-state"]').text()).toBe('✓ Đã đạt');
    expect(section(w, GROUP_A).text()).toContain('4 TC dư tính cho Tự chọn Computer Science (C)');
    expect(section(w, GROUP_C).text()).toContain('+4 TC dư từ nhóm khác');
    expect(rowsOf(w, GROUP_C)[0]).toEqual(['ZZ301', 'Học phần thử ZZ301', '4', 'Tính ở nhóm khác · Tính ở nhóm Kiến thức Computer Science (A): tự chọn', '7']);
  });

  it('lists the graduation conditions with their citations, and the unchecked ones as for the school', async () => {
    const { w } = await render();
    expect(w.get('[data-test="graduation"]').text()).toContain(AUDIT_MESSAGES.vi.graduationNotYet);
    const unmet = w.get('[data-test="conditions-unmet"]').text();
    expect(unmet).toContain('Kiến thức Computer Science (A): bắt buộc');
    expect(unmet).toContain('Tích lũy tối thiểu 20 TC của khóa');
    const notChecked = w.get('[data-test="conditions-not-checked"]');
    expect(notChecked.text()).toContain(AUDIT_MESSAGES.vi.notCheckedTitle);
    expect(notChecked.text()).toContain('? Chuẩn ngoại ngữ của trường QĐ 1175/QĐ-KHTN Điều 17.3.d');
    expect(notChecked.text()).toContain('QĐ 1175/QĐ-KHTN Điều 2.7');
    expect(notChecked.text()).not.toContain('Đã đạt');
  });

  it('falls back on the API’s own words for a condition it does not know', async () => {
    const base = degreeAudit();
    const notChecked = [{ id: 'zz_new_condition', kind: 'zz_new_condition' as GraduationConditionKind, subjectId: null, description: 'A synthetic new condition', citation: 'QĐ 1175/QĐ-KHTN Điều 99', status: 'not_checked' as const }];
    const { w } = await render(degreeAudit({ graduation: { ...base.graduation, notChecked } }));
    expect(w.get('[data-test="conditions-not-checked"]').text()).toContain('A synthetic new condition QĐ 1175/QĐ-KHTN Điều 99');
  });

  it('shows each term’s load, averages and cap violations with the citation and the petition route', async () => {
    const { w } = await render();
    const row = w.get('[data-test="terms"] tbody tr');
    expect(row.text()).toContain('HK1 2024–2025');
    expect(row.text()).toContain('Học kỳ chính · 10–22 TC');
    const violation = row.get('[data-test="cap-violation"]').text();
    expect(violation).toContain('5 TC, dưới mức tối thiểu 10 TC');
    expect(violation).toContain('QĐ 1175/QĐ-KHTN Điều 7.2');
    expect(row.get('[data-test="cap-route"]').text()).toBe('Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường, qua đơn được khoa đồng ý và Hiệu trưởng phê duyệt (QĐ 1175/QĐ-KHTN Điều 7.2.b).');
    expect(violation).not.toContain('Allowed by');
    useLocale().set('en');
    await flushPromises();
    expect(row.get('[data-test="cap-route"]').text()).toBe(AUDIT_MESSAGES.en.capRoutes.below_minimum);
  });

  it('shows the load without exempt courses, with a note only on a term that has some (Điều 7.1.b; decision R2)', async () => {
    const base = degreeAudit();
    const first = base.terms[0]!;
    const graded = { ...first, term: { year: 2024, number: 2 as const }, credits: 4, loadCredits: 4, attempts: first.attempts.filter((attempt) => attempt.result !== 'exempt') };
    const { w } = await render(degreeAudit({ terms: [first, graded] }));
    const exemptTerm = w.get('[data-test="term-2024-1"]');
    expect(exemptTerm.get('[data-test="term-credits"]').text()).toBe('5');
    expect(exemptTerm.get('[data-test="term-exempt-note"]').text()).toBe('Không tính các học phần được miễn (Điều 7.1.b).');
    expect(w.get('[data-test="term-2024-2"]').find('[data-test="term-exempt-note"]').exists()).toBe(false);
    useLocale().set('en');
    await flushPromises();
    expect(exemptTerm.get('[data-test="term-exempt-note"]').text()).toBe('Exempt courses are not counted (Điều 7.1.b).');
  });

  it('shows no note on a term that lists an exempt attempt of a course the load still counts (answer R2.4)', async () => {
    const first = degreeAudit().terms[0]!;
    const counted = { ...first, credits: first.loadCredits };
    const { w } = await render(degreeAudit({ terms: [counted] }));
    expect(counted.attempts.some((attempt) => attempt.result === 'exempt')).toBe(true);
    expect(w.get('[data-test="term-2024-1"]').find('[data-test="term-exempt-note"]').exists()).toBe(false);
  });

  it('shows the passed note in both languages only when the term total is below its passing attempts', async () => {
    const first = degreeAudit().terms[0]!;
    const lower = { ...first, passedCredits: first.passedCredits - 1 };
    const equal = { ...first, term: { year: 2024, number: 2 as const } };
    const { w } = await render(degreeAudit({ terms: [lower, equal] }));
    const lowerTerm = w.get('[data-test="term-2024-1"]');
    expect(lowerTerm.get('[data-test="term-passed"]').text()).toBe('8');
    expect(lowerTerm.get('[data-test="term-passed-note"]').text()).toBe(AUDIT_MESSAGES.vi.passedHint);
    expect(w.get('[data-test="term-2024-2"]').find('[data-test="term-passed-note"]').exists()).toBe(false);
    useLocale().set('en');
    await flushPromises();
    expect(lowerTerm.get('[data-test="term-passed-note"]').text()).toBe(AUDIT_MESSAGES.en.passedHint);
  });

  it('shows no passed note when a failed attempt is the only extra credit', async () => {
    const first = degreeAudit().terms[0]!;
    const failed = { ...first.attempts[2]!, code: 'ZZ202', name: 'Test course ZZ202', grade: 4, passed: false };
    const { w } = await render(degreeAudit({ terms: [{ ...first, attempts: [...first.attempts, failed] }] }));
    expect(w.get('[data-test="term-2024-1"]').find('[data-test="term-passed-note"]').exists()).toBe(false);
  });

  it('lists the courses that count toward nothing, and the warnings', async () => {
    const { w } = await render();
    expect(w.get('[data-test="unmatched"]').text()).toContain('ZZ999 Môn ngoài chương trình thử · 3 TC · 9');
    expect(w.get('[data-test="warnings"]').text()).toContain('ZZ999: không thuộc nhóm nào');
  });

  it('gives both credit figures when the transcript and the curriculum disagree', async () => {
    const warnings: DegreeAudit['warnings'] = [
      { code: 'credits_differ', courseCode: 'ZZ201', message: 'The transcript gives 3 credits and the curriculum 4; the audit counts the smaller number.', transcriptCredits: [3], curriculumCredits: 4 },
    ];
    const { w } = await render(degreeAudit({ warnings }));
    expect(w.get('[data-test="warnings"] li').text()).toBe('ZZ201: bảng điểm ghi 3 TC, chương trình đào tạo ghi 4 TC; số nhỏ hơn được tính.');
    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="warnings"] li').text()).toBe('ZZ201: the transcript gives 3 credits and the curriculum 4; the smaller number counts.');
  });

  it('prints from one button, named in both languages', async () => {
    const print = vi.fn();
    vi.stubGlobal('print', print);
    const { w } = await render();
    expect(w.get('[data-test="print-pdf"]').text()).toBe('In / Lưu PDF');
    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="print-pdf"]').text()).toBe('Print / Save as PDF');
    await w.get('[data-test="print-pdf"]').trigger('click');
    expect(print).toHaveBeenCalledTimes(1);
  });

  it('with no transcript, shows every group at zero and points to the upload', async () => {
    const { w } = await render(emptyAudit());
    expect(w.get('[data-test="no-transcript"] a').attributes('href')).toBe('/transcript');
    expect(w.findAll('[data-test="group"]')).toHaveLength(3);
    expect(section(w, GROUP_A).text()).toContain('0 / 8 TC');
    expect(rowsOf(w, GROUP_A).map((cells) => cells[3])).toEqual(['Chưa học', 'Chưa học']);
    expect(section(w, GROUP_C).text()).not.toContain('✓');
    expect(w.find('[data-test="conditions-met"]').exists()).toBe(false);
    expect(w.find('[data-test="terms"]').exists()).toBe(false);
    expect(w.find('[data-test="unmatched"]').exists()).toBe(false);
  });

  it('gives each figure PERF-01 times its own selector, and marks the load as busy', async () => {
    mockApi({ 'GET /users/me/audit': degreeAudit() });
    const app = await setup('/audit');
    wrapper = mount(AuditView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    expect(wrapper.get('[data-test="loading"]').attributes('aria-busy')).toBe('true');
    await flushPromises();
    const w = wrapper;
    const text = (test: string) => w.get(`[data-test="${test}"]`).text();
    expect(w.find('[aria-busy="true"]').exists()).toBe(false);
    expect(text('graduation-status')).toBe(AUDIT_MESSAGES.vi.graduationNotYet);
    expect(text('credits-toward-total')).toBe('8 / 20 TC');
    expect(text('credits-remaining')).toBe('còn 12 TC');
    expect(text('credits-in-progress')).toBe('4 TC đang học');
    expect(text('credits-accumulated')).toBe('9 TC tích lũy');
    expect(text('credits-excluded')).toBe('Trong đó 1 TC không tính vào tổng tín chỉ tốt nghiệp.');
    expect(text('gpa-average')).toBe('7,75');
    expect(text('gpa-accumulated-average')).toBe('8');
    expect(text('gpa-four-point')).toBe('3,5');
    expect(text('gpa-classification')).toBe(AUDIT_MESSAGES.vi.classifications.very_good);
    const term = w.get('[data-test="term-2024-1"]');
    expect(term.get('[data-test="term-credits"]').text()).toBe('5');
    expect(term.get('[data-test="term-passed"]').text()).toBe('9');
    expect(term.get('[data-test="term-average"]').text()).toBe('7,75');
    expect(term.get('[data-test="term-cumulative"]').text()).toBe('8');
    expect(w.find(`[data-test="group"][data-group="${GROUP_A}"]`).exists()).toBe(true);
  });

  it('explains that the passed column counts curriculum courses only, in both languages', async () => {
    const { w } = await render();
    expect(w.get('[data-test="term-passed-header"]').attributes('title')).toBe(AUDIT_MESSAGES.vi.passedHint);
    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="term-passed-header"]').attributes('title')).toBe(AUDIT_MESSAGES.en.passedHint);
  });

  it('switches to English, with course names in English where the API has them', async () => {
    const { w } = await render();
    useLocale().set('en');
    await flushPromises();
    expect(w.get('h1').text()).toBe(AUDIT_MESSAGES.en.auditTitle);
    expect(rowsOf(w, GROUP_C)[0]).toEqual(['ZZ414', 'Test elective ZZ414', '4', 'In progress', '–']);
    expect(rowsOf(w, GROUP_A)[1]![4]).toBe('4.5');
  });

  it('writes one credit and one condition in the singular in English', async () => {
    const base = degreeAudit();
    const groups = [group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', { requiredCredits: 1, remainingCredits: 1, courses: [course('ZZ201', { credits: 1 })] })];
    const { w } = await render(degreeAudit({ groups, graduation: { ...base.graduation, unmet: base.graduation.unmet.slice(0, 1) } }));
    useLocale().set('en');
    await flushPromises();
    const missing = section(w, GROUP_A).get('[data-test="missing"]').text();
    expect(missing).toContain('Still missing: 1 credit ·');
    expect(section(w, GROUP_A).text()).toContain('0 / 1 credit');
    expect(section(w, GROUP_A).text()).not.toMatch(/\b1 credits\b/);
  });

  describe('the link from the dashboard', () => {
    const scrolled: string[] = [];
    beforeEach(() => {
      scrolled.length = 0;
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this.id);
      };
    });
    afterEach(() => {
      if (ORIGINAL_SCROLL) Object.defineProperty(Element.prototype, 'scrollIntoView', ORIGINAL_SCROLL);
      else delete (Element.prototype as Partial<Element>).scrollIntoView;
    });

    it('scrolls to the group the dashboard linked to, once the audit is drawn', async () => {
      await render(degreeAudit(), `/audit#group-${GROUP_A}`);
      expect(scrolled).toEqual([`group-${GROUP_A}`]);
    });

    it('takes the hash as the router decoded it, so a stray % neither throws nor scrolls', async () => {
      const errors = vi.fn();
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const { w } = await render(degreeAudit(), '/audit#group-%25', errors);
      expect(errors).not.toHaveBeenCalled();
      expect(scrolled).toEqual([]);
      expect(w.findAll('[data-test="group"]')).toHaveLength(3);
    });
  });

  it('sends a student without a program to onboarding', async () => {
    const { w } = await render(status(409, { statusCode: 409, code: 'onboarding_required', message: 'Finish onboarding' }));
    expect(w.get('[data-test="onboarding-required"] a').attributes('href')).toBe('/onboarding');
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it('shows an error with a retry when the audit cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(status(503));
    expect(w.get('[role="alert"]').text()).toContain(AUDIT_MESSAGES.vi.loadFailed);
    expect(w.find('[data-test="group"]').exists()).toBe(false);
  });

  it('on a 401 signs the student out and shows no error of its own', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(status(401));
    expect(useAuth().signedIn).toBe(false);
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it('labels course and term cells with localized column names for mobile cards', async () => {
    const { w } = await render();
    const courseCells = section(w, GROUP_A).get('tbody tr').findAll('td[data-label]');
    expect(courseCells.map((td) => td.attributes('data-label'))).toEqual([AUDIT_MESSAGES.vi.credits, AUDIT_MESSAGES.vi.status, AUDIT_MESSAGES.vi.grade]);
    const termCells = w.get('[data-test="terms"] tbody tr').findAll('td[data-label]');
    expect(termCells.map((td) => td.attributes('data-label'))).toEqual([
      AUDIT_MESSAGES.vi.load,
      AUDIT_MESSAGES.vi.passed,
      AUDIT_MESSAGES.vi.termAverage,
      AUDIT_MESSAGES.vi.cumulative,
      AUDIT_MESSAGES.vi.status,
    ]);
  });

  describe('a group that one of several options completes', () => {
    const graduation = (options: GroupCoverage['options'], courses: CourseCoverage[], overrides: Partial<GroupCoverage> = {}) =>
      degreeAudit({
        groups: [group(GROUP_A, 'Kiến thức tốt nghiệp', { kind: 'elective', requiredCredits: 10, remainingCredits: 10, options, courses, ...overrides })],
      });
    const option = (courseCodes: string[], started = false, passed = false) => ({ courseCodes, started, passed });
    const done = { status: 'passed', result: 'graded', grade: 8 } as const;
    const doing = { status: 'in_progress', result: 'in_progress' } as const;
    const missingOf = async (audit: DegreeAudit) => section((await render(audit)).w, GROUP_A).get('[data-test="missing"] p').text();
    const thesis = () => option(['ZZT1']);

    it.each([
      ['vi', 'Còn thiếu: 10 TC · Hoàn thành một phương án: ZZT1 hoặc ZZT2 + ZZT3'],
      ['en', 'Still missing: 10 credits · Complete one option: ZZT1 or ZZT2 + ZZT3'],
    ] as const)('lists the options when none is started (%s)', async (lang, line) => {
      useLocale().set(lang);
      expect(await missingOf(graduation([thesis(), option(['ZZT2', 'ZZT3'])], [course('ZZT1'), course('ZZT2'), course('ZZT3')]))).toBe(line);
    });

    it.each([
      ['vi', 'Còn thiếu: 10 TC · Đạt ZZT3 để xong ZZT2 + ZZT3, hoặc đạt ZZT1'],
      ['en', 'Still missing: 10 credits · Pass ZZT3 to finish ZZT2 + ZZT3, or pass ZZT1'],
    ] as const)('names what is left of the started option first (%s)', async (lang, line) => {
      useLocale().set(lang);
      expect(await missingOf(graduation([thesis(), option(['ZZT2', 'ZZT3'], true)], [course('ZZT1'), course('ZZT2', done), course('ZZT3')]))).toBe(line);
    });

    it('counts a course passed in another group as done', async () => {
      const courses = [course('ZZT1'), course('ZZT2', { status: 'counted_in_other_group' }), course('ZZT3')];
      expect(await missingOf(graduation([thesis(), option(['ZZT2', 'ZZT3'], true)], courses))).toContain('Đạt ZZT3 để xong ZZT2 + ZZT3, hoặc đạt ZZT1');
    });

    it('puts an option in progress first and still asks to pass it', async () => {
      const courses = [course('ZZT1'), course('ZZT2', doing), course('ZZT3')];
      const audit = graduation([thesis(), option(['ZZT2', 'ZZT3'], true)], courses, { inProgressCredits: 5, remainingCredits: 5 });
      expect(await missingOf(audit)).toContain('Đạt ZZT2 + ZZT3, hoặc đạt ZZT1');
    });

    it('says nothing about options once the group is met', async () => {
      const audit = graduation([option(['ZZT1'], true, true), option(['ZZT2', 'ZZT3'])], [course('ZZT1', done)], { met: true, passedCredits: 10, remainingCredits: 0 });
      expect(await missingOf(audit)).toBe(`Còn thiếu: ${AUDIT_MESSAGES.vi.nothingMissing}`);
    });
  });
});
