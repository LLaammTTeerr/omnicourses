import { describe, expect, it } from 'vitest';
import { PLAN_ISSUE_CODES, type PlanIssueCode } from '../rules/types.js';
import { TRANSCRIPT_RESULTS, type TranscriptResult } from '../transcript/transcript-entry.js';
import { auditFacts, courseFacts, type EngineFact, factLines, graduationSummary, MAX_PLAN_LINES, planCountFacts, planFacts, planLines, planRefsOf, renderFact } from './engine-facts.js';
import { redactPersonalData } from './redaction.js';
import { SYNTHETIC_COURSE, SYNTHETIC_RECORD, TEST_CATALOGUE } from './testing/advisor-test-kit.js';

const unchecked = [{ id: 'language', description: 'Chuẩn ngoại ngữ', citation: 'QĐ 1175/QĐ-KHTN Điều 17.3.d', status: 'not_checked' }];
const audit = (status: 'done' | 'not_yet') => ({
  engine: 'available',
  result: {
    graduation: { status, met: [], unmet: status === 'done' ? [] : [{ id: 'g', description: 'Core: CSC10002', citation: 'x', status: 'not_met' }], notChecked: unchecked },
    credits: { towardTotal: 7, inProgressTowardTotal: 4, totalRequired: 138, remaining: 131 },
    gpa: { accumulatedAverage: 6.5, gradedCredits: 7 },
  },
});

const missing = (code: string) => ({ code, inProgress: false });
const taking = (code: string) => ({ code, inProgress: true });

describe('engine facts', () => {
  it('names the facts of a course, a record and an unavailable engine', () => {
    expect(courseFacts(SYNTHETIC_COURSE).map((f) => f.id)).toEqual(['course:CSC10001']);
    expect(courseFacts(null)).toEqual([]);
    expect(courseFacts({ found: false, code: 'ZZ030' })).toEqual([]);
    expect(auditFacts(SYNTHETIC_RECORD, { engine: 'unavailable', reason: 'onboarding_required' }).map((f) => f.id)).toEqual([
      'record',
      'record:CSC10001:2024-1',
      'record:MTH00003:2024-1',
      'record:CSC10002:2024-2',
      'audit:unavailable',
    ]);
    expect(planFacts({ engine: 'unavailable', reason: 'onboarding_required' }).map((f) => f.id)).toEqual(['plan:unavailable']);
  });

  it('caps the plan issues, and says how many more there are', () => {
    const issues = Array.from({ length: 21 }, (_, i) => ({ code: 'placed_twice', message: `Synthetic issue ${i + 1}.`, citation: null }));
    const facts = planFacts({ engine: 'available', result: { issues } });
    expect(facts.map((f) => f.id)).toEqual([...Array.from({ length: 20 }, (_, i) => `plan:issue:${i + 1}`), 'plan:more']);
    expect(renderFact(facts[20]!.fact, 'en')).toBe('Plan check (rule engine): …and 1 more: open the planner to see every plan issue.');
    expect(renderFact(facts[20]!.fact, 'vi')).toBe('Kiểm tra lộ trình (bộ máy quy tắc): …và 1 vấn đề khác: mở trang Lộ trình để xem tất cả.');
  });

  it('gives no fact for a result of an unknown shape', () => {
    expect(auditFacts({ name: 'x' }, { engine: 'available', result: { eligibleToGraduate: true } }).map((f) => f.id)).toEqual([]);
    expect(planFacts({ issues: 'none' })).toEqual([]);
  });

  it('renders the degree audit in fixed words, and never "can graduate" while the school still checks something (R12)', () => {
    const done = auditFacts(null, audit('done'));
    expect(done.map((f) => f.id)).toEqual(['audit:graduation', 'audit:credits', 'audit:gpa']);
    const [graduation, credits, gpa] = done.map((f) => renderFact(f.fact, 'en'));
    expect(graduation).toBe('Degree audit (rule engine): every condition the engine can check is met. The school still checks the conditions the engine cannot: Chuẩn ngoại ngữ.');
    expect(graduation).not.toMatch(/can graduate|eligible/i);
    expect(credits).toBe('Degree audit (rule engine): 7 of 138 credits count toward the program total; 4 credits in progress.');
    expect(gpa).toBe('Degree audit (rule engine): accumulated average 6.50 over 7 graded credits.');
    expect(factLines(auditFacts(null, audit('not_yet'))[0]!.fact, 'vi')).toEqual([
      'Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất. Điều kiện chưa đạt:',
      '• Core: CSC10002',
      'Điều kiện bộ máy không kiểm tra được: Chuẩn ngoại ngữ.',
    ]);
  });

  it('words every graduation condition in the answer language, from the names the audit holds (#466)', () => {
    const condition = (kind: string, subjectId: string | null, description: string) => ({ id: kind, kind, subjectId, description, citation: 'x', status: 'not_met' });
    const fixed = ['foreign_language_standard', 'it_standard', 'study_time_limit', 'defence_education_certificate', 'no_prosecution_or_suspension'];
    const result = {
      groups: [{ id: 'g1', name: 'Kiến thức Math' }],
      combinedMinimums: [{ id: 'm1', name: 'Kiến thức tự chọn', creditsMin: 43 }],
      credits: { towardTotal: 7, inProgressTowardTotal: 4, totalRequired: 163, remaining: 156 },
      graduation: {
        status: 'not_yet',
        unmet: [
          condition('requirement_group', 'g1', 'Requirement group "Kiến thức Math"'),
          condition('combined_minimum', 'm1', '"Kiến thức tự chọn": at least 43 credits across its groups'),
          condition('total_credits', null, 'At least 163 credits toward the cohort total'),
        ],
        notChecked: fixed.map((kind) => condition(kind, null, `English text of ${kind}`)),
      },
    };
    const [graduation] = auditFacts(null, { engine: 'available', result });
    expect(factLines(graduation!.fact, 'vi')).toEqual([
      'Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất. Điều kiện chưa đạt:',
      '• Nhóm học phần "Kiến thức Math"',
      '• "Kiến thức tự chọn": tối thiểu 43 tín chỉ',
      '• Tích lũy tối thiểu 163 tín chỉ của khóa',
      'Điều kiện bộ máy không kiểm tra được: Chuẩn ngoại ngữ của trường; Chuẩn tin học của chương trình; ' +
        'Hoàn thành trong thời gian học tối đa; Chứng chỉ Giáo dục quốc phòng - An ninh; Không bị truy cứu trách nhiệm hình sự hoặc đang bị kỷ luật đình chỉ học tập.',
    ]);
    expect(factLines(graduation!.fact, 'en')).toEqual([
      'Degree audit (rule engine): not complete. Conditions not met:',
      '• Requirement group "Kiến thức Math"',
      '• "Kiến thức tự chọn": at least 43 credits across its groups',
      '• At least 163 credits toward the cohort total',
      `Conditions the engine cannot check: ${fixed.map((kind) => `English text of ${kind}`).join('; ')}.`,
    ]);
  });

  it.each<[string, object, string, string]>([
    ['courses missing, apart from those in progress', { missingCourses: [missing('ZZ101'), taking('ZZ102'), missing('ZZ103')], remainingCredits: 8, inProgressCredits: 4 }, 'còn thiếu ZZ101, ZZ103; đang học ZZ102', 'still needs ZZ101, ZZ103; in progress: ZZ102'],
    ['only courses in progress', { missingCourses: [taking('ZZ102')] }, 'đang học ZZ102', 'in progress: ZZ102'],
    ['the options left', { missingOptions: [[missing('ZZ108')], [missing('ZZ109'), missing('ZZ110')]], remainingCredits: 10 }, 'cần hoàn thành một phương án: ZZ108 hoặc ZZ109 + ZZ110', 'one option to complete: ZZ108 or ZZ109 + ZZ110'],
    ['the option in progress', { missingOptions: [[missing('ZZ108')], [taking('ZZ109'), missing('ZZ110')]], inProgressCredits: 0 }, 'cần hoàn thành một phương án: ZZ108 hoặc ZZ109 (đang học) + ZZ110', 'one option to complete: ZZ108 or ZZ109 (in progress) + ZZ110'],
    ['credits', { remainingCredits: 1, inProgressCredits: 4 }, 'còn 1 tín chỉ; đang học 4 tín chỉ', '1 credit to go; 4 credits in progress'],
    ['only credits in progress', { remainingCredits: 0, inProgressCredits: 3 }, 'đang học 3 tín chỉ', '3 credits in progress'],
  ])('names what an unmet group and combined minimum still need: %s', (_, needed, vi, en) => {
    const unmet = (kind: string, subjectId: string, description: string) => ({ id: kind, kind, subjectId, description, citation: 'x', status: 'not_met' });
    const result = {
      groups: [{ id: 'g1', name: 'Vật lý', ...needed }],
      combinedMinimums: [{ id: 'm1', name: 'Tự chọn', creditsMin: 43, remainingCredits: 23, inProgressCredits: 0 }],
      graduation: { status: 'not_yet', unmet: [unmet('requirement_group', 'g1', 'Requirement group "Physics"'), unmet('combined_minimum', 'm1', '"Tự chọn": at least 43 credits across its groups')], notChecked: [] },
    };
    const { fact } = auditFacts(null, { engine: 'available', result })[0]!;
    for (const language of ['vi', 'en'] as const) expect(redactPersonalData(renderFact(fact, language)).redacted, 'the next question sends this text back').toBe(false);
    expect(factLines(fact, 'vi').slice(1, 3)).toEqual([`• Nhóm học phần "Vật lý" (${vi})`, '• "Tự chọn": tối thiểu 43 tín chỉ (còn 23 tín chỉ)']);
    expect(factLines(fact, 'en').slice(1, 3)).toEqual([`• Requirement group "Physics" (${en})`, '• "Tự chọn": at least 43 credits across its groups (23 credits to go)']);
  });

  it('words a missing cohort total, and a condition it does not know, without inventing a name', () => {
    const result = {
      graduation: {
        status: 'not_yet',
        unmet: [
          { id: 'total_credits', kind: 'total_credits', subjectId: null, description: 'The cohort total is not recorded', citation: 'x', status: 'not_checked' },
          { id: 'group:gone', kind: 'requirement_group', subjectId: 'gone', description: 'Requirement group "Kiến thức Math"', citation: 'x', status: 'not_met' },
          { id: 'new', kind: 'a_new_kind', subjectId: null, description: 'A condition added later', citation: 'x', status: 'not_met' },
        ],
        notChecked: [],
      },
    };
    expect(factLines(auditFacts(null, { engine: 'available', result })[0]!.fact, 'vi')).toEqual([
      'Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất. Điều kiện chưa đạt:',
      '• Tổng tín chỉ của khóa chưa được ghi nhận',
      '• Requirement group "Kiến thức Math"',
      '• A condition added later',
      'Điều kiện bộ máy không kiểm tra được: không có.',
    ]);
  });

  it('renders a course and a transcript row in both languages', () => {
    const course = courseFacts(SYNTHETIC_COURSE)[0]!.fact;
    expect(renderFact(course, 'en')).toBe('Course catalogue: CSC10001 Introduction to Programming (Nhập môn lập trình), 4 credits. Listed in: APCS cohort 2024: Core (compulsory).');
    expect(renderFact(course, 'vi')).toBe('Danh mục học phần: CSC10001 Nhập môn lập trình, 4 tín chỉ. Thuộc: APCS khóa 2024: Core (bắt buộc).');
    const row = auditFacts(SYNTHETIC_RECORD, null)[2]!.fact;
    expect(renderFact(row, 'vi')).toBe('Bảng điểm của bạn: MTH00003, 3 tín chỉ, học kỳ 1 năm học 2024–2025, có điểm, điểm 4,5.');
  });

  const GRADE = 7;
  const RESULT_TEXT: Record<TranscriptResult, Record<'vi' | 'en', string>> = {
    graded: { vi: 'có điểm, điểm 7,0', en: 'graded, grade 7.0' },
    in_progress: { vi: 'đang học', en: 'in progress' },
    pass: { vi: 'đạt', en: 'passed' },
    fail: { vi: 'không đạt', en: 'failed' },
    exempt: { vi: 'miễn', en: 'exempt' },
  };

  it.each(TRANSCRIPT_RESULTS)('renders a transcript row with the result %s in both languages', (result) => {
    const courses = [{ code: 'ZZ101', credits: 3, result, grade: result === 'graded' ? GRADE : null, term: { year: 2024, number: 2 } }];
    const row = auditFacts({ program: 'APCS', cohort: 2024, courses }, null)[1]!.fact;
    expect(renderFact(row, 'vi')).toBe(`Bảng điểm của bạn: ZZ101, 3 tín chỉ, học kỳ 2 năm học 2024–2025, ${RESULT_TEXT[result].vi}.`);
    expect(renderFact(row, 'en')).toBe(`Your transcript: ZZ101, 3 credits, term 2 of 2024–2025, ${RESULT_TEXT[result].en}.`);
  });

  it('names the kind of each requirement group that lists a course, and says when none does', () => {
    const elective = { programCode: 'APCS', cohortYear: 2025, requirementGroupName: 'Electives', kind: 'elective' };
    const listed = courseFacts({ ...SYNTHETIC_COURSE, memberships: [...SYNTHETIC_COURSE.memberships, elective] })[0]!.fact;
    expect(renderFact(listed, 'vi')).toBe('Danh mục học phần: CSC10001 Nhập môn lập trình, 4 tín chỉ. Thuộc: APCS khóa 2024: Core (bắt buộc); APCS khóa 2025: Electives (tự chọn).');
    expect(renderFact(listed, 'en')).toBe(
      'Course catalogue: CSC10001 Introduction to Programming (Nhập môn lập trình), 4 credits. Listed in: APCS cohort 2024: Core (compulsory); APCS cohort 2025: Electives (elective).',
    );
    const unlisted = courseFacts({ ...SYNTHETIC_COURSE, memberships: [] })[0]!.fact;
    expect(renderFact(unlisted, 'vi')).toBe('Danh mục học phần: CSC10001 Nhập môn lập trình, 4 tín chỉ. Thuộc: không có.');
    expect(renderFact(unlisted, 'en')).toBe('Course catalogue: CSC10001 Introduction to Programming (Nhập môn lập trình), 4 credits. Listed in: none.');
  });

  it('does not repeat the kind after a group name that ends with it', () => {
    const named = { programCode: 'APCS', cohortYear: 2025, requirementGroupName: 'Kiến thức Bắt buộc', requirementGroupNameEn: 'Computer Science (A): compulsory', kind: 'compulsory' };
    const listed = courseFacts({ ...SYNTHETIC_COURSE, memberships: [named] })[0]!.fact;
    expect(renderFact(listed, 'en')).toContain('APCS cohort 2025: Computer Science (A): compulsory.');
    expect(renderFact(listed, 'vi')).toContain('APCS khóa 2025: Kiến thức Bắt buộc.');
  });

  it('names a requirement group in English in an English answer when the group has an English name (#747)', () => {
    const math = { programCode: 'APCS', cohortYear: 2025, requirementGroupName: 'Toán học', requirementGroupNameEn: 'Mathematics', kind: 'compulsory' };
    const listed = courseFacts({ ...SYNTHETIC_COURSE, memberships: [math] })[0]!.fact;
    expect(renderFact(listed, 'en')).toContain('Listed in: APCS cohort 2025: Mathematics (compulsory).');
    expect(renderFact(listed, 'vi')).toContain('Thuộc: APCS khóa 2025: Toán học (bắt buộc).');
  });

  it('removes an invisible format character from a name, and puts nothing in its place (R17)', () => {
    const course = courseFacts({ ...SYNTHETIC_COURSE, nameVi: 'Nhập môn\u200b lập trình' })[0]!.fact;
    expect(renderFact(course, 'vi')).toBe('Danh mục học phần: CSC10001 Nhập môn lập trình, 4 tín chỉ. Thuộc: APCS khóa 2024: Core (bắt buộc).');
  });

  it('renders the record with its program and cohort, or says they are not given, in both languages', () => {
    const recordOf = (program: string | null, cohort: number | null) => auditFacts({ program, cohort, courses: [] }, null)[0]!.fact;
    expect(renderFact(recordOf('APCS', 2024), 'vi')).toBe('Hồ sơ của bạn: chương trình APCS, khóa 2024, 0 lượt học phần trong bảng điểm.');
    expect(renderFact(recordOf('APCS', 2024), 'en')).toBe('Your record: program APCS, cohort 2024, 0 course entries on the transcript.');
    expect(renderFact(recordOf(null, null), 'vi')).toBe('Hồ sơ của bạn: chương trình chưa khai báo, khóa chưa khai báo, 0 lượt học phần trong bảng điểm.');
    expect(renderFact(recordOf(null, null), 'en')).toBe('Your record: program not given, cohort not given, 0 course entries on the transcript.');
  });

  const RECORD_ROWS_LISTED = 60;

  it('lists at most sixty transcript rows as facts, the newest ones, and counts every row in the record', () => {
    const courses = Array.from({ length: RECORD_ROWS_LISTED + 1 }, (_, i) => ({ code: `ZZ${i}`, credits: 3, result: 'pass', grade: null, term: { year: 2024, number: 1 } }));
    const [record, ...rows] = auditFacts({ program: 'APCS', cohort: 2024, courses }, null);
    expect(rows).toHaveLength(RECORD_ROWS_LISTED);
    expect(rows.map((f) => f.id)).toEqual(courses.slice(1).map((c) => `record:${c.code}:2024-1`));
    expect(renderFact(record!.fact, 'en')).toBe(`Your record: program APCS, cohort 2024, ${courses.length} course entries on the transcript.`);
  });

  it('lists a course taken twice in one term once', () => {
    const attempt = { code: 'ZZ101', credits: 3, result: 'fail', grade: null, term: { year: 2024, number: 1 } };
    expect(auditFacts({ program: 'APCS', cohort: 2024, courses: [attempt, { ...attempt, result: 'pass' }] }, null).map((f) => f.id)).toEqual(['record', 'record:ZZ101:2024-1']);
  });

  it('gives no audit fact, and keeps the record facts, for an audit of a shape it does not know', () => {
    const facts = auditFacts(SYNTHETIC_RECORD, { engine: 'available', result: { graduation: { status: 'eligible', unmet: [], notChecked: [] } } });
    expect(facts.map((f) => f.id)).toEqual(['record', 'record:CSC10001:2024-1', 'record:MTH00003:2024-1', 'record:CSC10002:2024-2']);
  });

  const NO_ONBOARDING = {
    vi: 'Bộ máy quy tắc chưa thể kiểm tra hồ sơ của bạn: bạn chưa chọn chương trình và khóa ở bước khai báo ban đầu.',
    en: 'The rule engine cannot check your record yet: choose your program and cohort in onboarding first.',
  };
  const NO_CURRICULUM = {
    vi: 'OmniCourse chưa có chương trình đào tạo cho chương trình và khóa của bạn, nên bộ máy quy tắc chưa thể kiểm tra hồ sơ của bạn. Phòng Đào tạo có thể xác nhận.',
    en: 'OmniCourse has no curriculum for your program and cohort, so the rule engine cannot check your record. The academic affairs office can confirm.',
  };

  it.each([
    ['onboarding_required', 'audit', NO_ONBOARDING],
    ['onboarding_required', 'plan', NO_ONBOARDING],
    ['curriculum_not_found', 'audit', NO_CURRICULUM],
    ['curriculum_not_found', 'plan', NO_CURRICULUM],
    [
      'check_failed',
      'audit',
      {
        vi: 'Bộ máy quy tắc chưa xét được hồ sơ của bạn lúc này: hãy mở trang Xét tốt nghiệp để xem kết quả kiểm tra.',
        en: 'The rule engine could not run your degree audit this time: open the degree audit to see the check.',
      },
    ],
    [
      'check_failed',
      'plan',
      {
        vi: 'Bộ máy quy tắc chưa kiểm tra được lộ trình của bạn lúc này: hãy mở trang Lộ trình để xem kết quả kiểm tra.',
        en: 'The rule engine could not check your plans this time: open the planner to see the check.',
      },
    ],
  ] as const)('says in both languages why the engine gave no result (%s, %s check)', (reason, check, text) => {
    const unavailable = { engine: 'unavailable', reason };
    const [gap] = check === 'audit' ? auditFacts(null, unavailable) : planFacts(unavailable);
    expect(renderFact(gap!.fact, 'vi')).toBe(text.vi);
    expect(renderFact(gap!.fact, 'en')).toBe(text.en);
  });

  it('renders the degree audit, its credits and its average in Vietnamese too', () => {
    const [graduation, credits, gpa] = auditFacts(null, audit('done')).map((f) => renderFact(f.fact, 'vi'));
    expect(graduation).toBe('Bảng xét tốt nghiệp (bộ máy quy tắc): mọi điều kiện bộ máy kiểm tra được đều đạt. Nhà trường vẫn xét các điều kiện bộ máy không kiểm tra được: Chuẩn ngoại ngữ.');
    expect(credits).toBe('Bảng xét tốt nghiệp (bộ máy quy tắc): 7 trên 138 tín chỉ tính vào tổng của chương trình; 4 tín chỉ đang học.');
    expect(gpa).toBe('Bảng xét tốt nghiệp (bộ máy quy tắc): điểm trung bình tích lũy 6,50 trên 7 tín chỉ có điểm.');
  });

  it('renders credits with no cohort total, and an average there is none of yet, in both languages', () => {
    const credits = auditFacts(null, { engine: 'available', result: { credits: { towardTotal: 7, inProgressTowardTotal: 4, totalRequired: null, remaining: null } } })[0]!.fact;
    expect(renderFact(credits, 'vi')).toBe('Bảng xét tốt nghiệp (bộ máy quy tắc): 7 tín chỉ tính vào tổng của chương trình; 4 tín chỉ đang học.');
    expect(renderFact(credits, 'en')).toBe('Degree audit (rule engine): 7 credits count toward the program total; 4 credits in progress.');
    const gpa = auditFacts(null, { engine: 'available', result: { gpa: { accumulatedAverage: null, gradedCredits: 0 } } })[0]!.fact;
    expect(renderFact(gpa, 'vi')).toBe('Bảng xét tốt nghiệp (bộ máy quy tắc): chưa có điểm trung bình tích lũy.');
    expect(renderFact(gpa, 'en')).toBe('Degree audit (rule engine): no accumulated average yet.');
  });

  it('names no group or minimum that a condition does not point to, even when the audit lists others', () => {
    const unmet = (kind: string, description: string) => ({ id: `${kind}:gone`, kind, subjectId: 'gone', description, citation: 'x', status: 'not_met' });
    const result = {
      groups: [{ id: 'g1', name: 'Kiến thức cơ sở' }],
      combinedMinimums: [{ id: 'm1', name: 'Kiến thức tự chọn', creditsMin: 43 }],
      graduation: {
        status: 'not_yet',
        unmet: [unmet('requirement_group', 'Requirement group "Gone"'), unmet('combined_minimum', '"Gone": at least 10 credits across its groups')],
        notChecked: [],
      },
    };
    expect(factLines(auditFacts(null, { engine: 'available', result })[0]!.fact, 'vi')).toEqual([
      'Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất. Điều kiện chưa đạt:',
      '• Requirement group "Gone"',
      '• "Gone": at least 10 credits across its groups',
      'Điều kiện bộ máy không kiểm tra được: không có.',
    ]);
  });

  const PETITION = 'Được phép nếu có đơn được duyệt (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
  const BELOW_MINIMUM_WARNING = 'Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường, qua đơn được khoa ủng hộ và Hiệu trưởng duyệt (QĐ 1175/QĐ-KHTN Điều 7.2.b).';
  const VI: Record<PlanIssueCode, string> = {
    prerequisite_not_met: 'ZZ101 cần học xong ZZ100, ZZ099 trước học kỳ 1 năm học 2025–2026.',
    prerequisites_not_recorded: 'ZZ101: chưa ghi nhận môn tiên quyết, nên chưa kiểm tra.',
    not_offered: 'ZZ101 không mở ở học kỳ 1; chỉ mở ở học kỳ 2, 3.',
    offering_terms_not_recorded: 'ZZ101: chưa ghi nhận học kỳ mở môn, nên chưa kiểm tra.',
    load_below_minimum: `học kỳ 1 năm học 2025–2026 có 12 tín chỉ, dưới mức tối thiểu 14 tín chỉ. ${BELOW_MINIMUM_WARNING}`,
    load_above_maximum: `học kỳ 1 năm học 2025–2026 có 26 tín chỉ, vượt mức tối đa 24 tín chỉ. ${PETITION}`,
    caps_not_checked: 'Chưa ghi nhận loại hình đào tạo của chương trình, nên chưa kiểm tra giới hạn tín chỉ của học kỳ 1 năm học 2025–2026.',
    load_not_checked: 'Có môn chưa rõ số tín chỉ, nên học kỳ 1 năm học 2025–2026 có ít nhất 26 tín chỉ; chưa kiểm tra giới hạn tín chỉ.',
    placed_twice: 'ZZ101 được xếp ở nhiều học kỳ, kể cả học kỳ 1 năm học 2025–2026; mỗi môn chỉ xếp một lần.',
    already_passed: 'ZZ101 đã đạt trước học kỳ 1 năm học 2025–2026: học lại là cải thiện điểm, và điểm lần học sau cùng là điểm chính thức kể cả khi thấp hơn.',
    already_in_progress: 'ZZ101 đang học trước học kỳ 1 năm học 2025–2026 và kế hoạch coi như sẽ đạt: học lại để cải thiện điểm, hoặc học lại nếu trượt.',
    not_in_curriculum: 'ZZ101 không thuộc chương trình đào tạo này, nên không tính cho yêu cầu nào.',
    credits_not_recorded: 'ZZ101 không có trong danh mục học phần, nên chưa rõ số tín chỉ và không tính vào số tín chỉ của học kỳ 1 năm học 2025–2026.',
    requirement_not_covered: 'Khi hoàn tất kế hoạch, Khối kiến thức cơ sở vẫn còn thiếu: 20/24 tín chỉ; chưa xếp ZZ100, ZZ099.',
    past_term_no_attempt: 'ZZ101 xếp ở học kỳ 1 năm học 2025–2026, học kỳ đã qua, nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt.',
    before_earliest_term: 'ZZ101 chỉ được học từ học kỳ 2 năm học 2027–2028 trở đi đối với khóa của bạn, nên không xếp ở học kỳ 1 năm học 2025–2026.',
    not_directly_after: 'ZZ101 phải học ngay học kỳ sau ZZ100, tức học kỳ 2 năm học 2027–2028, không phải học kỳ 1 năm học 2025–2026.',
    registration_credits_below_minimum: 'Để học ZZ101 ở học kỳ 1 năm học 2025–2026, khi đăng ký ở học kỳ trước đó bạn cần ít nhất 140 tín chỉ tích lũy đã hoàn thành; theo kế hoạch bạn mới có 120 tín chỉ.',
  };
  const FIGURES_BELOW_A_LIMIT: Partial<Record<PlanIssueCode, { credits: number; limit: number }>> = {
    load_below_minimum: { credits: 12, limit: 14 },
    requirement_not_covered: { credits: 20, limit: 24 },
    registration_credits_below_minimum: { credits: 120, limit: 140 },
  };
  const issueOf = (code: PlanIssueCode) => ({
    code,
    message: `Engine message for ${code}.`,
    citation: 'QĐ 1175/QĐ-KHTN Điều 7',
    term: { year: 2025, number: 1 },
    courseCode: 'ZZ101',
    missingCourseCodes: ['ZZ100', 'ZZ099'],
    offeredTermNumbers: [2, 3],
    credits: 26,
    limit: 24,
    requiredTerm: { year: 2027, number: 2 },
    afterCourseCode: 'ZZ100',
    requirementName: 'Khối kiến thức cơ sở',
    plans: [1],
    ...FIGURES_BELOW_A_LIMIT[code],
  });

  const DEFAULT_PLAN = { number: 1, planId: 'p-default', counts: { violation: 1, flag: 0, unknown: 0 }, requirementsShort: 0 };
  const issueFact = (issue: object) => planFacts({ engine: 'available', result: { plans: [DEFAULT_PLAN], issues: [issue] } }).find((f) => f.id === 'plan:issue:1')!.fact;

  it.each(PLAN_ISSUE_CODES)('renders the plan issue %s in Vietnamese from its fields, and in English as the engine wrote it', (code) => {
    const fact = issueFact(issueOf(code));
    expect(renderFact(fact, 'vi')).toBe(`Kiểm tra lộ trình (bộ máy quy tắc): ${VI[code]} (QĐ 1175/QĐ-KHTN Điều 7)`);
    expect(renderFact(fact, 'en')).toBe(`Plan check (rule engine): Engine message for ${code}. (QĐ 1175/QĐ-KHTN Điều 7)`);
  });

  it('names the cohort total when a coverage issue has no requirement name, and gives no fact for an unknown issue code', () => {
    const total = { ...issueOf('requirement_not_covered'), requirementName: null, missingCourseCodes: [], credits: 120, limit: 138 };
    expect(renderFact(issueFact(total), 'vi')).toBe(
      'Kiểm tra lộ trình (bộ máy quy tắc): Khi hoàn tất kế hoạch, tổng số tín chỉ của khóa vẫn còn thiếu: 120/138 tín chỉ. (QĐ 1175/QĐ-KHTN Điều 7)',
    );
    expect(planFacts({ engine: 'available', result: { issues: [{ ...issueOf('placed_twice'), code: 'synthetic_issue' }] } })).toEqual([]);
  });

  it('names the graduation choices instead of a full credit ratio when a slot holds the credits', () => {
    const issue = { ...issueOf('requirement_not_covered'), requirementName: 'Kiến thức tốt nghiệp', credits: 10, limit: 10, missingOptions: [['ZZT1'], ['ZZT2', 'ZZT3']] };
    const [result] = planFacts({ engine: 'available', result: { issues: [issue] } });
    expect(renderFact(result!.fact, 'vi')).toContain('Kiến thức tốt nghiệp vẫn cần hoàn thành một phương án: ZZT1 hoặc ZZT2 + ZZT3.');
  });

  it('names no credit figure for a requirement with no credit minimum of its own', () => {
    const uncovered = { ...issueOf('requirement_not_covered'), limit: null, missingCourseCodes: [] };
    expect(renderFact(issueFact(uncovered), 'vi')).toBe(
      'Kiểm tra lộ trình (bộ máy quy tắc): Khi hoàn tất kế hoạch, Khối kiến thức cơ sở vẫn còn thiếu. (QĐ 1175/QĐ-KHTN Điều 7)',
    );
  });
});

describe('the short rule-result lines beside a picked record fact (#465)', () => {
  const graduationOf = (status: 'done' | 'not_yet') => {
    const fact = auditFacts(null, audit(status)).find((f) => f.id === 'audit:graduation')!.fact;
    return graduationSummary((fact as Extract<EngineFact, { kind: 'graduation' }>).graduation);
  };

  it('keeps the audit verdict and counts the conditions, in both languages', () => {
    expect(renderFact(graduationOf('not_yet'), 'vi')).toBe('Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất, 1 điều kiện chưa đạt: mở trang Xét tốt nghiệp để xem danh sách.');
    expect(renderFact(graduationOf('done'), 'en')).toBe(
      'Degree audit (rule engine): every condition the engine can check is met; the school still checks 1 condition the engine cannot: open the degree audit for the list.',
    );
    expect(renderFact(graduationOf('done'), 'vi')).toBe(
      'Bảng xét tốt nghiệp (bộ máy quy tắc): mọi điều kiện bộ máy kiểm tra được đều đạt; nhà trường vẫn xét 1 điều kiện bộ máy không kiểm tra được: mở trang Xét tốt nghiệp để xem danh sách.',
    );
  });

  const PLANS = [
    { number: 1, planId: 'p-default', counts: { violation: 4, flag: 2, unknown: 2 }, requirementsShort: 0 },
    { number: 2, planId: 'p-generated', counts: { violation: 0, flag: 0, unknown: 22 }, requirementsShort: 0 },
  ];
  const countsOf = (plans: object[]) => planCountFacts({ engine: 'available', result: { plans, issues: [] } });

  it('gives each plan its own line with the planner counts, in both languages, and refers to the plan by id, never in the text (#749)', () => {
    const lines = countsOf(PLANS);
    expect(lines.map((f) => f.id)).toEqual(['plan:counts:1', 'plan:counts:2']);
    expect(lines.map((f) => renderFact(f.fact, 'en'))).toEqual([
      'Plan check (rule engine): 4 violations, 2 worth a look, 2 not recorded yet: open the planner for the list.',
      'Plan check (rule engine): 0 violations, 0 worth a look, 22 not recorded yet: open the planner for the list.',
    ]);
    expect(renderFact(lines[0]!.fact, 'vi')).toBe('Kiểm tra lộ trình (bộ máy quy tắc): 4 vi phạm, 2 cần xem lại, 2 chưa ghi nhận: mở trang Lộ trình để xem danh sách.');
    expect(lines.map((f) => planRefsOf(f.fact))).toEqual([[{ number: 1, planId: 'p-default' }], [{ number: 2, planId: 'p-generated' }]]);
  });

  it('reports a plan whose only issues are requirements still short, and never as a plan with nothing wrong, in both languages', () => {
    const short = (requirementsShort: number, unknown = 0) => countsOf([{ number: 1, planId: 'p-short', counts: { violation: 0, flag: 0, unknown }, requirementsShort }]).map((f) => f.fact);
    expect(planLines(short(9)).map((f) => renderFact(f, 'en'))).toEqual([
      'Plan check (rule engine): 0 violations, 0 worth a look, 0 not recorded yet; 9 requirements still short: open the planner for the list.',
    ]);
    expect(renderFact(short(1, 4)[0]!, 'en')).toBe('Plan check (rule engine): 0 violations, 0 worth a look, 4 not recorded yet; 1 requirement still short: open the planner for the list.');
    expect(renderFact(short(9, 4)[0]!, 'vi')).toBe('Kiểm tra lộ trình (bộ máy quy tắc): 0 vi phạm, 0 cần xem lại, 4 chưa ghi nhận; 9 yêu cầu còn thiếu: mở trang Lộ trình để xem danh sách.');
  });

  it('refers a plan issue to every plan that has it', () => {
    const facts = planFacts({ engine: 'available', result: { plans: PLANS, issues: [{ code: 'not_in_curriculum', message: 'In both.', citation: null, plans: [1, 2] }] } });
    const fact = facts.find((f) => f.id === 'plan:issue:1')!.fact;
    expect(renderFact(fact, 'en')).toBe('Plan check (rule engine): In both.');
    expect(planRefsOf(fact)).toEqual([{ number: 1, planId: 'p-default' }, { number: 2, planId: 'p-generated' }]);
  });

  it('lists only the plans with something to report, the first five, and says how many more there are, in both languages', () => {
    const clean = { number: 1, planId: 'p-clean', counts: { violation: 0, flag: 0, unknown: 0 }, requirementsShort: 0 };
    expect(planLines(countsOf([clean]).map((f) => f.fact))).toEqual([]);
    const many = Array.from({ length: MAX_PLAN_LINES + 3 }, (_, i) => ({ number: i + 2, planId: `p${i}`, counts: { violation: 1, flag: 0, unknown: 0 }, requirementsShort: 0 }));
    const lines = planLines(countsOf([clean, ...many]).map((f) => f.fact));
    expect(lines).toHaveLength(MAX_PLAN_LINES + 1);
    expect(lines.slice(0, MAX_PLAN_LINES).flatMap(planRefsOf).map((r) => r.number)).toEqual([2, 3, 4, 5, 6]);
    expect(renderFact(lines.at(-1)!, 'en')).toBe('Plan check (rule engine): …and 3 more plans with issues: open the planner for the list.');
    expect(renderFact(lines.at(-1)!, 'vi')).toBe('Kiểm tra lộ trình (bộ máy quy tắc): …và 3 kế hoạch khác có vấn đề: mở trang Lộ trình để xem danh sách.');
    expect(renderFact(planLines(countsOf(many.slice(0, MAX_PLAN_LINES + 1)).map((f) => f.fact)).at(-1)!, 'en')).toBe(
      'Plan check (rule engine): …and 1 more plan with issues: open the planner for the list.',
    );
  });
});

describe('the courses a saved plan holds for its next term (#834)', () => {
  const NEXT = { term: { year: 2026, number: 2 }, courseCodes: ['ZZ101', 'ZZ102'], slots: 0, credits: 8 };
  const plan = (number: number, nextPlanned: object | null) => ({ number, planId: `p${number}`, counts: { violation: 0, flag: 0, unknown: 0 }, requirementsShort: 0, nextPlanned });
  const factsOf = (plans: object[]) => planFacts({ engine: 'available', result: { plans, issues: [] } });

  it.each([
    [NEXT, 'học kỳ 2 năm học 2026–2027 có ZZ101, ZZ102 (8 tín chỉ).', 'term 2 of 2026–2027 holds ZZ101, ZZ102 (8 credits).'],
    [{ ...NEXT, courseCodes: ['ZZ101'], slots: 2, credits: 1 }, 'học kỳ 2 năm học 2026–2027 có ZZ101, 2 chỗ tự chọn (1 tín chỉ).', 'term 2 of 2026–2027 holds ZZ101, 2 elective slots (1 credit).'],
    [{ ...NEXT, courseCodes: [], slots: 1, credits: 3 }, 'học kỳ 2 năm học 2026–2027 có 1 chỗ tự chọn (3 tín chỉ).', 'term 2 of 2026–2027 holds 1 elective slot (3 credits).'],
  ])('writes them in both languages and refers to the plan by id, never by name', (nextPlanned, vi, en) => {
    const [fact] = factsOf([plan(1, null), plan(2, nextPlanned)]);
    expect(fact!.id).toBe('plan:next_term:2');
    expect(renderFact(fact!.fact, 'vi')).toBe(`Kế hoạch đã lưu của bạn: ${vi}`);
    expect(renderFact(fact!.fact, 'en')).toBe(`Your saved plan: ${en}`);
    expect(planRefsOf(fact!.fact)).toEqual([{ number: 2, planId: 'p2' }]);
  });

  it('says so when the student has no saved plan, and nothing when the plans were not listed', () => {
    const [fact, ...rest] = factsOf([]);
    expect(rest).toEqual([]);
    expect(fact!.id).toBe('plan:none');
    expect(renderFact(fact!.fact, 'vi')).toBe('Bạn chưa lưu kế hoạch nào: mở trang Lộ trình để tạo một kế hoạch.');
    expect(renderFact(fact!.fact, 'en')).toBe('You have no saved plan yet: open the planner to make one.');
    expect(planFacts({ engine: 'available', result: { issues: [] } })).toEqual([]);
  });

  it('offers the first five plans, so that a tool result stays within its share', () => {
    const many = Array.from({ length: MAX_PLAN_LINES + 2 }, (_, i) => plan(i + 1, NEXT));
    expect(factsOf(many).map((f) => f.id)).toEqual([1, 2, 3, 4, 5].map((n) => `plan:next_term:${n}`));
  });

  it('is worded so that the redaction leaves every course code of the catalogue in it', () => {
    const codes = [...TEST_CATALOGUE];
    for (const code of codes) {
      const [fact] = factsOf([plan(1, { ...NEXT, courseCodes: [code, 'ZZ102'] })]);
      for (const language of ['vi', 'en'] as const) expect(redactPersonalData(renderFact(fact!.fact, language)).redacted, code).toBe(false);
    }
  });
});

describe('the credit range of the next term (#749, ADR 0012)', () => {
  const withRange = (nextTermLoad: object | null) => ({ engine: 'available', result: { ...audit('not_yet').result, nextTermLoad } });
  const rangeOf = (nextTermLoad: object | null) => auditFacts(null, withRange(nextTermLoad)).find((f) => f.id === 'audit:next_term_load')?.fact;
  const LETTER_1856 = { term: { year: 2026, number: 2 }, min: 9, max: 22, minimumCitation: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a', maximumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2' };

  it('states the engine minimum and maximum with their sources, in both languages', () => {
    expect(renderFact(rangeOf(LETTER_1856)!, 'en')).toBe(
      'Credit limits (rule engine): for term 2 of 2026–2027 you may register 9 to 22 credits (CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a; QĐ 1175/QĐ-KHTN Điều 7.2).',
    );
    expect(renderFact(rangeOf(LETTER_1856)!, 'vi')).toBe(
      'Giới hạn tín chỉ (bộ máy quy tắc): học kỳ 2 năm học 2026–2027 được đăng ký từ 9 đến 22 tín chỉ (CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a; QĐ 1175/QĐ-KHTN Điều 7.2).',
    );
  });

  it('states only the maximum for a term with no minimum, and cites a shared source once', () => {
    const summer = { term: { year: 2025, number: 3 }, min: null, max: 12, minimumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2', maximumCitation: 'QĐ 1175/QĐ-KHTN Điều 7.2' };
    expect(renderFact(rangeOf(summer)!, 'en')).toBe('Credit limits (rule engine): for term 3 of 2025–2026 you may register at most 12 credits (QĐ 1175/QĐ-KHTN Điều 7.2).');
    expect(renderFact(rangeOf({ ...summer, min: 14, max: 25 })!, 'en')).toBe('Credit limits (rule engine): for term 3 of 2025–2026 you may register 14 to 25 credits (QĐ 1175/QĐ-KHTN Điều 7.2).');
  });

  it('has no range fact when the engine has none (no training type recorded)', () => {
    expect(rangeOf(null)).toBeUndefined();
  });
});
