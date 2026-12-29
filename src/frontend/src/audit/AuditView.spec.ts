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
const words = (text: string) => text.replace(/\s+/g, ' ').trim();
const rowsOf = (w: VueWrapper, id: string) =>
  section(w, id)
    .findAll('tr.course')
    .map((row) => row.findAll('th, td').map((cell) => words(cell.text())));
const isOpen = (w: VueWrapper, id: string) => section(w, id).get('h3 button').attributes('aria-expanded');

async function openBasis(w: VueWrapper) {
  await w.get('[data-test="basis-open"]').trigger('click');
  await flushPromises();
  return w.get('dialog[open]');
}

async function openCourse(w: VueWrapper, code: string) {
  await w.get(`[data-test="course-${code}"] button`).trigger('click');
  await flushPromises();
  return w.get('[data-test="course-detail"]');
}

describe('AuditView (F3, ADR 0013)', () => {
  it('shows every group with its progress and its courses, the ones that still need work first', async () => {
    const { w } = await render();
    expect(w.findAll('[data-test="group"] h3').map((h) => h.text())).toEqual([
      'Kiến thức Computer Science (A): bắt buộc',
      'Kiến thức Math',
      'Tự chọn Computer Science (C)',
    ]);
    expect(section(w, GROUP_A).get('[data-test="group-amount"]').text()).toBe('4/8');
    expect(section(w, GROUP_A).get('[data-test="group-state"]').text()).toBe('');
    expect(section(w, GROUP_A).get('[role="progressbar"]').attributes('aria-valuenow')).toBe('4');
    expect(rowsOf(w, GROUP_A)).toEqual([
      ['Học phần thử ZZ202', 'ZZ202', '4', 'Chưa đạt 4,5'],
      ['Học phần thử ZZ201', 'ZZ201', '4', 'Đã đạt 8,0'],
    ]);
    expect(rowsOf(w, GROUP_MATH)).toEqual([
      ['Học phần thử ZZ101', 'ZZ101', '4', 'Miễn'],
      ['Học phần thử ZZ090Không tính vào 20 tín chỉ', 'ZZ090', '1', 'Đã đạt'],
    ]);
    expect(section(w, GROUP_MATH).get('[data-test="group-state"]').text()).toBe('Đã đạt');
  });

  it('draws each opened group as a table with a band for each result, and only credit totals the server gave', async () => {
    const { w } = await render();
    expect(section(w, GROUP_A).findAll('thead th').map((column) => column.text())).toEqual(['Môn học', 'Mã', 'Tín chỉ', 'Kết quả']);
    expect(section(w, GROUP_A).findAll('.band').map((band) => band.findAll('th, td').map((cell) => cell.text()))).toEqual([['Chưa đạt', '', ''], ['Đã đạt', '4', '']]);
    expect(section(w, GROUP_A).findAll('.code').every((code) => code.classes().includes('g-core'))).toBe(true);
  });

  it('gives a course code and the head of its band one look for each state, in the colour of the group', async () => {
    const statuses = ['passed', 'in_progress', 'not_taken', 'failed', 'counted_in_other_group'] as const;
    const courses = statuses.map((state, n) => course(`ZZ30${n}`, { status: state }));
    const { w } = await render(degreeAudit({ groups: [group(GROUP_A, 'Nhóm thử', { courses })] }));
    const looks = Object.fromEntries(section(w, GROUP_A).findAll('[data-test="band"]').map((band) => [
      band.get('.band th').text(),
      [band.get('.code').classes().filter((name) => name !== 'code' && name !== 'c'), band.find('.band-mark').exists() ? band.get('.band-mark').classes().slice(1) : 'icon'],
    ]));
    expect(looks).toEqual({
      'Đã đạt': [['g-core', 'solid'], ['solid']],
      'Đang học': [['g-core', 'tinted'], ['tinted']],
      'Chưa học': [['g-core', 'hollow'], ['hollow']],
      'Chưa đạt': [['g-core', 'hollow', 'failed'], 'icon'],
      'Tính ở nhóm khác': [['g-core', 'solid'], ['solid']],
    });
  });

  it('says the total is still needed only when no figure above can say how much is left', async () => {
    const { w } = await render();
    expect(w.get('[data-test="credits-remaining"]').text()).toBe('Còn 12 tín chỉ');
    w.unmount();
    const base = degreeAudit();
    const unknown = await render(degreeAudit({ credits: { ...base.credits, totalRequired: null, remaining: null } }));
    expect(unknown.w.get('[data-test="conditions-unmet"]').text()).toBe('Còn thiếuChưa rõ tổng tín chỉ của khóa');
  });

  it('draws the bar of a combined minimum without the hue of any group', async () => {
    const base = degreeAudit();
    const { w } = await render(degreeAudit({ combinedMinimums: [{ ...base.combinedMinimums[0]!, credits: 4 }] }));
    const combined = w.get(`#combined-${COMBINED}`);
    expect(combined.find('.progress-part.tone-neutral').exists()).toBe(true);
    expect(combined.html()).not.toMatch(/\bg-(core|elec|math)\b/);
  });

  it('gives a failed course its icon as well as its colour', async () => {
    const { w } = await render();
    expect(w.find('[data-test="course-ZZ202"] .outcome.failed .icon').exists()).toBe(true);
  });

  it('opens a group that still needs work and folds a finished one, until the student says otherwise', async () => {
    const { w } = await render();
    expect([GROUP_A, GROUP_MATH, GROUP_C].map((id) => isOpen(w, id))).toEqual(['true', 'false', 'true']);
    await section(w, GROUP_MATH).get('h3 button').trigger('click');
    await section(w, GROUP_A).get('h3 button').trigger('click');
    expect([GROUP_A, GROUP_MATH].map((id) => isOpen(w, id))).toEqual(['false', 'true']);
  });

  it('shows the courses that need no work only on demand', async () => {
    const { w } = await render();
    const button = section(w, GROUP_A).get('[data-test="show-all"]');
    expect([button.text(), button.attributes('aria-expanded')]).toEqual(['Xem cả 2 môn', 'false']);
    await button.trigger('click');
    expect([button.text(), button.attributes('aria-expanded')]).toEqual([AUDIT_MESSAGES.vi.showFewer, 'true']);
  });

  it('opens a course in a drawer with what it counts toward and each attempt', async () => {
    const { w } = await render();
    const detail = await openCourse(w, 'ZZ090');
    expect(w.get('dialog h2').text()).toBe('Học phần thử ZZ090');
    expect(detail.get('[data-test="counts-total"]').text()).toBe('Không');
    expect(detail.get('[data-test="counts-gpa"]').text()).toBe('Không');
    expect(detail.findAll('[data-test="course-attempt"]').map((li) => words(li.text()))).toEqual(['HK1 2024–2025Đã đạt']);
  });

  it('says when what a group lacks is all in progress, never "0 tín chỉ" missing', async () => {
    const groups = [group(GROUP_A, 'Kiến thức Computer Science (A): tự chọn', { kind: 'elective', passedCredits: 4, inProgressCredits: 4, remainingCredits: 0 })];
    const { w } = await render(degreeAudit({ groups }));
    expect(section(w, GROUP_A).get('[data-test="missing"]').text()).toBe('Chờ kết quả 4 tín chỉ');
  });

  it('orders the courses a compulsory group still needs by urgency, never calling one in progress "chưa đạt"', async () => {
    const groups = [
      group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', {
        passedCredits: 4,
        inProgressCredits: 4,
        remainingCredits: 0,
        courses: [
          course('ZZ201', { status: 'passed', result: 'graded', grade: 8 }),
          course('ZZ203'),
          course('ZZ204', { status: 'in_progress', result: 'in_progress' }),
          course('ZZ202', { status: 'failed', result: 'graded', grade: 4 }),
          course('ZZ205'),
        ],
      }),
    ];
    const { w } = await render(degreeAudit({ groups }));
    expect(rowsOf(w, GROUP_A).map(([, code, , result]) => [code, result])).toEqual([
      ['ZZ202', 'Chưa đạt 4,0'],
      ['ZZ204', 'Đang học'],
      ['ZZ203', 'Chưa học'],
      ['ZZ205', 'Chưa học'],
      ['ZZ201', 'Đã đạt 8,0'],
    ]);
  });

  it('keeps a course that still blocks the group though it counts in another one, and names that group in its drawer', async () => {
    const groups = [
      group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', {
        passedCredits: 4,
        remainingCredits: 4,
        courses: [course('ZZ201', { status: 'passed', result: 'graded', grade: 8 }), course('ZZ210', { status: 'in_progress', result: 'in_progress', countedInGroupId: GROUP_MATH })],
      }),
      group(GROUP_MATH, 'Kiến thức Math', { courses: [course('ZZ210', { status: 'in_progress', result: 'in_progress' })], inProgressCredits: 4, remainingCredits: 4 }),
    ];
    const { w } = await render(degreeAudit({ groups }));
    expect(rowsOf(w, GROUP_A)[0]).toEqual(['Học phần thử ZZ210', 'ZZ210', '4', 'Đang học']);
    expect((await openCourse(w, 'ZZ210')).text()).toContain('Kiến thức Math');
  });

  it('shows a group without a minimum of its own above its combined minimum, never as 0 / 0 and never as met', async () => {
    const { w } = await render();
    const elective = section(w, GROUP_C);
    expect(elective.get('[data-test="group-amount"]').text()).toBe('0 tín chỉ');
    expect(elective.find('[data-test="group-state"]').exists()).toBe(false);
    expect(elective.find('[role="progressbar"]').exists()).toBe(false);
    expect(rowsOf(w, GROUP_C)).toEqual([['Học phần thử ZZ414', 'ZZ414', '4', 'Đang học']]);
    const combined = w.get(`#combined-${COMBINED}`);
    expect(words(combined.text())).toBe('Cộng chung4 tín chỉ đang học0/12');
    expect(combined.element.parentElement).toBe(elective.element.parentElement);
    expect((await openBasis(w)).get('[data-test="basis"]').text()).toContain('Ghi chú thử của khối tự chọn.');
  });

  it('never says a combined minimum not met is missing 0 credits', async () => {
    const base = degreeAudit();
    const combinedMinimums = [{ ...base.combinedMinimums[0]!, credits: 0, inProgressCredits: 12, remainingCredits: 0, met: false }];
    const { w } = await render(degreeAudit({ combinedMinimums }));
    expect(words(w.get(`#combined-${COMBINED}`).text())).toBe('Cộng chungChờ kết quả 12 tín chỉ0/12');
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
        courses: [course('ZZ303', { status: 'counted_in_other_group', result: 'graded', grade: 7, countedInGroupId: GROUP_A })],
      }),
    ];
    const met = [{ id: `group:${GROUP_A}`, kind: 'requirement_group' as const, subjectId: GROUP_A, description: 'Requirement group "Kiến thức Computer Science (A): tự chọn"', citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.b', status: 'met' as const }];
    const { w } = await render(degreeAudit({ groups, graduation: { ...base.graduation, unmet: [], met } }));
    expect(section(w, GROUP_A).get('[data-test="group-state"]').text()).toBe('Đã đạt');
    expect(section(w, GROUP_A).text()).toContain('4 tín chỉ dư tính cho Tự chọn Computer Science (C)');
    expect(section(w, GROUP_C).text()).toContain('+4 tín chỉ dư từ nhóm khác');
    expect(rowsOf(w, GROUP_C)[0]).toEqual(['Học phần thử ZZ303', 'ZZ303', '4', 'Tính ở nhóm khác 7,0']);
    expect((await openCourse(w, 'ZZ303')).text()).toContain('Kiến thức Computer Science (A): tự chọn');
  });

  it('lists the conditions that have no row of their own, the unchecked ones as for the school, and every citation in the basis', async () => {
    const { w } = await render();
    expect(w.get('[data-test="graduation"]').text()).toContain(AUDIT_MESSAGES.vi.graduationNotYet);
    expect(w.find('[data-test="conditions-unmet"]').exists()).toBe(false);
    const dialog = await openBasis(w);
    const notChecked = dialog.get('[data-test="conditions-not-checked"]');
    expect(notChecked.text()).toContain(AUDIT_MESSAGES.vi.notCheckedTitle);
    expect(notChecked.text()).toContain('Chuẩn ngoại ngữ của trường');
    expect(notChecked.text()).not.toContain('Đã đạt');
    const basis = dialog.get('[data-test="basis"]');
    expect(basis.text()).toContain(AUDIT_MESSAGES.vi.basisTitle);
    for (const clause of ['17.3.b', '17.3.d', '2.7']) expect(basis.text()).toContain(`QĐ 1175/QĐ-KHTN Điều ${clause}`);
  });

  it.each(['vi', 'en'] as const)('keeps what the school checks and the method off the page, behind one info button (%s)', async (lang) => {
    const { w } = await render();
    useLocale().set(lang);
    await flushPromises();
    const text = AUDIT_MESSAGES[lang];
    const inBasis = [text.notCheckedTitle, text.conditions.foreign_language_standard!, text.conditions.study_time_limit!, text.basisTitle, text.average, text.capBasisTitle];
    const paper = w.get('[data-test="basis-print"]');
    expect(paper.classes()).toContain('print-only');
    const onScreen = w.element.cloneNode(true) as Element;
    onScreen.querySelectorAll('.print-only').forEach((part) => part.remove());
    for (const words of inBasis) {
      expect(paper.text()).toContain(words);
      expect(onScreen.textContent).not.toContain(words);
    }
    const button = w.get('[data-test="basis-open"]');
    expect([button.attributes('aria-label'), button.attributes('title')]).toEqual([text.coverageTitle, text.coverageTitle]);
    const dialog = await openBasis(w);
    expect(dialog.get('h2').text()).toBe(text.coverageTitle);
    expect(dialog.findAll('h3').map((title) => title.text())).toEqual([text.notCheckedTitle, text.basisTitle]);
    for (const words of inBasis) expect(dialog.text()).toContain(words);
    await dialog.get('.dialog-close').trigger('click');
    await flushPromises();
    expect(w.find('dialog [data-test="basis"]').exists()).toBe(false);
  });

  it('falls back on the API’s own words for a condition it does not know', async () => {
    const base = degreeAudit();
    const notChecked = [{ id: 'zz_new_condition', kind: 'zz_new_condition' as GraduationConditionKind, subjectId: null, description: 'A synthetic new condition', citation: 'QĐ 1175/QĐ-KHTN Điều 99', status: 'not_checked' as const }];
    const { w } = await render(degreeAudit({ graduation: { ...base.graduation, notChecked } }));
    const dialog = await openBasis(w);
    expect(dialog.get('[data-test="conditions-not-checked"]').text()).toContain('A synthetic new condition');
    expect(dialog.get('[data-test="basis"]').text()).toContain('QĐ 1175/QĐ-KHTN Điều 99');
  });

  it('shows each term’s load, averages and cap violations with the citation and the petition route', async () => {
    const { w } = await render();
    const row = w.get('[data-test="terms"] tbody tr');
    expect(row.text()).toContain('HK1 2024–2025');
    expect(row.get('[data-test="cap-violation"]').text()).toBe('5 tín chỉ, dưới mức tối thiểu 10 tín chỉ');
    expect(w.get('[data-test="cap-violations"]').text()).toBe('HK1 2024–2025 · 5 tín chỉ, dưới mức tối thiểu 10 tín chỉ');
    expect(w.get('[data-test="cap-route"]').text()).toBe('Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường, qua đơn được khoa đồng ý và Hiệu trưởng phê duyệt.');
    expect((await openBasis(w)).get('[data-test="cap-basis"]').text()).toBe('QĐ 1175/QĐ-KHTN Điều 7.2.b');
    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="cap-route"]').text()).toBe(AUDIT_MESSAGES.en.capRoutes.below_minimum);
  });

  it('draws each term as a credit bar and marks a term below the minimum, with the rule sentence on the mark', async () => {
    const first = degreeAudit().terms[0]!;
    const next = { ...first, term: { year: 2024, number: 2 as const }, loadCredits: 20, passedCredits: 15, average: 7.25, cumulativeAccumulatedAverageChange: -0.25, capViolations: [] };
    const { w } = await render(degreeAudit({ terms: [first, next] }));
    const [short, full] = [w.get('[data-test="term-2024-1"]'), w.get('[data-test="term-2024-2"]')];
    expect(short.classes()).toContain('short');
    expect(short.get('[data-test="minimum-tick"]').attributes('style')).toBe('left: 50%;');
    expect(short.get('[data-test="cap-description"]').text()).toBe(AUDIT_MESSAGES.vi.capRoutes.below_minimum);
    expect(full.classes()).not.toContain('short');
    expect(full.find('[data-test="minimum-tick"]').exists()).toBe(false);
    expect([full.get('.done').attributes('style'), full.get('.rest').attributes('style')]).toEqual(['width: 75%;', 'width: 25%;']);
    expect(full.get('[data-test="term-average-change"]').text()).toBe('−0,50');
    expect(full.get('[data-test="term-cumulative-change"]').text()).toBe('−0,25');
    expect(short.find('[data-test="term-average-change"]').exists()).toBe(false);
    await full.trigger('focus');
    expect(words(document.querySelector('.au-tip')!.textContent!)).toBe('HK2 2024–2025Tín chỉ đăng ký20Tín chỉ đạt15ĐTB học kỳ7,25GPA tích lũy8,00');
    await full.trigger('blur');
    expect(document.querySelector('.au-tip')).toBeNull();
  });

  it('counts the headline figures up, with the final value there for a screen reader', async () => {
    const { w } = await render();
    const settled = (selector: string) => w.get(`${selector} .count-up .sr-only`).text();
    expect(settled('[data-test="credits-toward-total"]')).toBe('8 / 20 tín chỉ');
    expect(settled('[data-test="gpa-accumulated-average"]')).toBe('8,00');
    expect(settled(`#group-${GROUP_A} [data-test="group-amount"]`)).toBe('4');
  });

  it('shows the load without exempt courses, with a note only on a term that has some (Điều 7.1.b; decision R2)', async () => {
    const base = degreeAudit();
    const first = base.terms[0]!;
    const graded = { ...first, term: { year: 2024, number: 2 as const }, credits: 4, loadCredits: 4, attempts: first.attempts.filter((attempt) => attempt.result !== 'exempt') };
    const { w } = await render(degreeAudit({ terms: [first, graded] }));
    const exemptTerm = w.get('[data-test="term-2024-1"]');
    expect(exemptTerm.get('[data-test="term-credits"]').text()).toBe('5');
    expect(exemptTerm.get('[data-test="term-exempt-note"]').text()).toBe(AUDIT_MESSAGES.vi.exemptNotCounted);
    expect(w.get('[data-test="term-2024-2"]').find('[data-test="term-exempt-note"]').exists()).toBe(false);
    useLocale().set('en');
    await flushPromises();
    expect(exemptTerm.get('[data-test="term-exempt-note"]').text()).toBe(AUDIT_MESSAGES.en.exemptNotCounted);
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

  it('lists the courses that count toward nothing, and does not warn about them a second time', async () => {
    const { w } = await render();
    expect(words(w.get('[data-test="unmatched"] li').text())).toBe('Môn ngoài chương trình thử ZZ999Đã đạt 9,0');
    expect(w.find('[data-test="warnings"]').exists()).toBe(false);
  });

  it('gives both credit figures when the transcript and the curriculum disagree', async () => {
    const warnings: DegreeAudit['warnings'] = [
      { code: 'credits_differ', courseCode: 'ZZ201', message: 'The transcript gives 3 credits and the curriculum 4; the audit counts the smaller number.', transcriptCredits: [3], curriculumCredits: 4 },
    ];
    const { w } = await render(degreeAudit({ warnings }));
    expect(w.get('[data-test="warnings"] li').text()).toBe('ZZ201: bảng điểm ghi 3 tín chỉ, chương trình ghi 4 tín chỉ. Tính số nhỏ hơn.');
    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="warnings"] li').text()).toBe('ZZ201: the transcript gives 3 credits and the curriculum 4. The smaller number counts.');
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

  it('with no transcript, shows every group folded at zero, no empty GPA, and points to the upload', async () => {
    const { w } = await render(emptyAudit());
    expect(w.get('[data-test="no-transcript"] a').attributes('href')).toBe('/transcript');
    expect(w.findAll('[data-test="group"]')).toHaveLength(3);
    expect(section(w, GROUP_A).text()).toContain('0/8');
    expect(rowsOf(w, GROUP_A).map((cells) => cells[3])).toEqual(['Chưa học', 'Chưa học']);
    expect(section(w, GROUP_C).find('[data-test="group-state"]').exists()).toBe(false);
    expect([GROUP_A, GROUP_MATH, GROUP_C].map((id) => isOpen(w, id))).toEqual(['false', 'false', 'false']);
    expect(w.find('[data-test="gpa"]').exists()).toBe(false);
    expect(w.find('[data-test="conditions-met"]').exists()).toBe(false);
    expect(w.find('[data-test="terms"]').exists()).toBe(false);
    expect(w.find('[data-test="unmatched"]').exists()).toBe(false);
  });

  it('gives each figure PERF-01 times its own selector, and marks the load as busy', async () => {
    mockApi({ 'GET /users/me/audit': degreeAudit() });
    const app = await setup('/audit');
    wrapper = mount(AuditView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    expect(wrapper.get('.load-swap').attributes('aria-busy')).toBe('true');
    await flushPromises();
    const w = wrapper;
    const text = (test: string) => w.get(`[data-test="${test}"]`).text();
    expect(w.find('[aria-busy="true"]').exists()).toBe(false);
    expect(text('graduation-status')).toBe(AUDIT_MESSAGES.vi.graduationNotYet);
    expect(text('credits-toward-total')).toBe('8 / 20 tín chỉ');
    expect(text('credits-remaining')).toBe('Còn 12 tín chỉ');
    expect(text('credits-in-progress')).toBe('4 tín chỉ đang học');
    await openBasis(w);
    expect(text('credits-accumulated')).toBe('9 tín chỉ');
    expect(text('credits-excluded')).toBe('1 tín chỉ ngoài tổng tốt nghiệp');
    expect(text('gpa-average')).toBe('7,75');
    expect(text('gpa-accumulated-average')).toBe('8,00');
    expect(text('gpa-four-point')).toBe('3,50');
    expect(text('gpa-classification')).toBe(AUDIT_MESSAGES.vi.classifications.very_good);
    const term = w.get('[data-test="term-2024-1"]');
    expect(term.get('[data-test="term-credits"]').text()).toBe('5');
    expect(term.get('[data-test="term-passed"]').text()).toBe('9');
    expect(term.get('[data-test="term-average"]').text()).toBe('7,75');
    expect(term.get('[data-test="term-cumulative"]').text()).toBe('8,00');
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
    expect(rowsOf(w, GROUP_C)[0]).toEqual(['Test elective ZZ414', 'ZZ414', '4', 'In progress']);
    expect(rowsOf(w, GROUP_A)[0]![3]).toBe('Failed 4.5');
  });

  it('writes one credit and one condition in the singular in English', async () => {
    const base = degreeAudit();
    const groups = [group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', { requiredCredits: 1, remainingCredits: 1, courses: [course('ZZ201', { credits: 1 })] })];
    const { w } = await render(degreeAudit({ groups, graduation: { ...base.graduation, unmet: base.graduation.unmet.slice(0, 1) } }));
    useLocale().set('en');
    await flushPromises();
    expect(AUDIT_MESSAGES.en.remaining(1)).toBe('1 credit left');
    expect(section(w, GROUP_A).text()).toContain('0/1');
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

    it('opens and scrolls to the group the dashboard linked to, once the audit is drawn', async () => {
      const { w } = await render(degreeAudit(), `/audit#group-${GROUP_MATH}`);
      expect(scrolled).toEqual([`group-${GROUP_MATH}`]);
      expect(isOpen(w, GROUP_MATH)).toBe('true');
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

  it('labels the term cells with localized column names for mobile cards', async () => {
    const { w } = await render();
    const termCells = w.get('[data-test="terms"] tbody tr').findAll('td[data-label]');
    expect(termCells.map((td) => td.attributes('data-label'))).toEqual([
      `${AUDIT_MESSAGES.vi.passed} / ${AUDIT_MESSAGES.vi.load}`,
      AUDIT_MESSAGES.vi.termAverage,
      AUDIT_MESSAGES.vi.cumulative,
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
    const missingOf = async (audit: DegreeAudit) => section((await render(audit)).w, GROUP_A).get('[data-test="options"]').text();
    const thesis = () => option(['ZZT1']);

    it.each([
      ['vi', 'Hoàn thành một phương án: ZZT1 hoặc ZZT2 + ZZT3.'],
      ['en', 'Complete one option: ZZT1 or ZZT2 + ZZT3.'],
    ] as const)('lists the options when none is started (%s)', async (lang, line) => {
      useLocale().set(lang);
      expect(await missingOf(graduation([thesis(), option(['ZZT2', 'ZZT3'])], [course('ZZT1'), course('ZZT2'), course('ZZT3')]))).toBe(line);
    });

    it.each([
      ['vi', 'Đạt ZZT3 để xong ZZT2 + ZZT3, hoặc đạt ZZT1.'],
      ['en', 'Pass ZZT3 to finish ZZT2 + ZZT3, or pass ZZT1.'],
    ] as const)('names what is left of the started option first (%s)', async (lang, line) => {
      useLocale().set(lang);
      expect(await missingOf(graduation([thesis(), option(['ZZT2', 'ZZT3'], true)], [course('ZZT1'), course('ZZT2', done), course('ZZT3')]))).toBe(line);
    });

    it('opens the group by itself and shows the credits it still lacks', async () => {
      const { w } = await render(graduation([thesis(), option(['ZZT2', 'ZZT3'])], [course('ZZT1'), course('ZZT2'), course('ZZT3')]));
      expect(isOpen(w, GROUP_A)).toBe('true');
      expect(section(w, GROUP_A).get('[data-test="group-amount"]').text()).toBe('0/10');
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
      const shown = section((await render(audit)).w, GROUP_A);
      expect(shown.find('[data-test="options"]').exists()).toBe(false);
      expect(shown.get('[data-test="group-state"]').text()).toBe(AUDIT_MESSAGES.vi.met);
    });
  });
});

describe('Finding a course on the degree audit', () => {
  const CALCULUS = course('ZZ101', { status: 'passed', result: 'graded', grade: 8, nameVi: 'Giải tích thử', nameEn: 'Test calculus' });
  const ALGEBRA = course('ZZ102', { nameVi: 'Đại số thử', nameEn: 'Test algebra' });
  const NETWORKS = course('ZZ201', { nameVi: 'Mạng máy tính thử', nameEn: 'Test networks' });
  const searchable = () =>
    degreeAudit({
      groups: [
        group(GROUP_A, 'Kiến thức Computer Science (A): bắt buộc', { courses: [NETWORKS] }),
        group(GROUP_MATH, 'Kiến thức Math', { passedCredits: 4, remainingCredits: 4, courses: [CALCULUS, ALGEBRA] }),
      ],
    });

  const search = (w: VueWrapper, text: string) => w.get('[data-test="audit-search"]').setValue(text);
  const onScreen = (w: VueWrapper, selector: string) => w.findAll<HTMLElement>(selector).filter(({ element }) => element.closest('.print-only, [style*="display: none"]') === null);
  const shownCourses = (w: VueWrapper) => onScreen(w, 'tr.course').map((row) => row.get('.code').text());
  const shownGroupIds = (w: VueWrapper) => onScreen(w, '[data-test="group"]').map((shown) => shown.attributes('data-group'));
  const openGroups = (w: VueWrapper) => [GROUP_A, GROUP_MATH].map((id) => isOpen(w, id));

  it.each([
    ['its code', 'zz102', ['ZZ102']],
    ['its Vietnamese name without accents, in any order', 'so dai', ['ZZ102']],
    ['its English name', 'networks', ['ZZ201']],
  ])('finds a course by %s, in its open group and no other', async (_, text, codes) => {
    const { w } = await render(searchable());
    await search(w, text);
    expect(shownCourses(w)).toEqual(codes);
    const [groupId] = shownGroupIds(w);
    expect(shownGroupIds(w)).toHaveLength(1);
    expect(isOpen(w, groupId!)).toBe('true');
    expect(w.find('[data-test="audit-search-empty"]').exists()).toBe(false);
  });

  it('shows a match that is normally behind "Show all"', async () => {
    const { w } = await render(searchable());
    expect(shownCourses(w)).not.toContain('ZZ101');
    await search(w, 'giai tich');
    expect(shownCourses(w)).toEqual(['ZZ101']);
    expect(onScreen(w, '[data-test="show-all"]')).toEqual([]);
  });

  it('changes no credit, bar or state of a group, and hides the credits of a whole band', async () => {
    const { w } = await render(searchable());
    const head = () => section(w, GROUP_MATH).get('.au-head');
    const figures = () => [head().get('[data-test="group-amount"]').text(), head().get('[data-test="group-state"]').text(), head().get('[role="progressbar"]').attributes('aria-valuenow'), w.get('[data-test="credits"]').text()];
    const before = figures();
    await search(w, 'giai tich');
    expect(figures()).toEqual(before);
    expect(onScreen(w, '.band .num > span')).toEqual([]);
  });

  it('lets a group be closed during a search, and brings the page back as it was when the field is empty', async () => {
    const { w } = await render(searchable());
    await section(w, GROUP_A).get('h3 button').trigger('click');
    const before = [openGroups(w), shownCourses(w)];
    await search(w, 'zz');
    expect(openGroups(w)).toEqual(['true', 'true']);
    await section(w, GROUP_MATH).get('h3 button').trigger('click');
    expect(openGroups(w)).toEqual(['true', 'false']);
    await search(w, 'zz1');
    expect(isOpen(w, GROUP_MATH)).toBe('true');
    await search(w, '');
    expect([openGroups(w), shownCourses(w)]).toEqual(before);
  });

  it('filters the courses outside the curriculum too, and says where a match is when only that list has one', async () => {
    const { w } = await render(searchable());
    await search(w, 'zz102');
    expect(onScreen(w, '[data-test="unmatched"]')).toEqual([]);
    await search(w, 'ngoai chuong trinh');
    expect(onScreen(w, '[data-test="unmatched"] li')).toHaveLength(1);
    expect(shownGroupIds(w)).toEqual([]);
    expect(w.get('[data-test="audit-search-empty"]').text()).toBe(AUDIT_MESSAGES.vi.foundOutsideOnly);
  });

  it('says so when no course matches', async () => {
    const { w } = await render(searchable());
    await search(w, 'zz không có');
    expect(shownCourses(w)).toEqual([]);
    expect(w.get('[role="status"] [data-test="audit-search-empty"]').text()).toBe(AUDIT_MESSAGES.vi.gradesNoResults);
  });

  it('prints the whole audit during a search, without the field', async () => {
    const { w } = await render(searchable());
    await search(w, 'zz102');
    const printed = w.findAll<HTMLElement>('tr.course').filter(({ element }) => element.closest('[style*="display: none"]') === null);
    expect(printed.map((row) => row.get('.code').text()).sort()).toEqual(['ZZ101', 'ZZ102', 'ZZ201']);
    expect(openGroups(w)).toEqual(['true', 'true']);
    expect(w.get('[data-test="audit-search"]').element.closest('.no-print')).not.toBeNull();
  });

  it('still opens the group a dashboard link names', async () => {
    Element.prototype.scrollIntoView = vi.fn();
    const { w } = await render(degreeAudit(), `/audit#group-${GROUP_MATH}`);
    expect(isOpen(w, GROUP_MATH)).toBe('true');
    await search(w, 'zz101');
    await search(w, '');
    expect(isOpen(w, GROUP_MATH)).toBe('true');
  });
});
