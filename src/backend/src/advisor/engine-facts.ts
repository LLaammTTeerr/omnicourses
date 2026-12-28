import { z } from 'zod';
import { CITATIONS, type FixedConditionKind, PLAN_ISSUE_CODES, PLAN_ISSUE_KINDS, type PlanIssueCode, type PlanIssueKind } from '../rules/types.js';
import type { AdvisorLanguage } from './advisor-prompt.js';
import { ENGINE_GAPS, type EngineGap } from './advisor-sources.js';

const term = z.object({ year: z.number().int(), number: z.number().int() });

const CourseSchema = z.object({
  code: z.string(),
  nameVi: z.string(),
  nameEn: z.string().nullable().optional(),
  credits: z.number(),
  memberships: z
    .array(z.object({ programCode: z.string(), cohortYear: z.number().int(), requirementGroupName: z.string(), requirementGroupNameEn: z.string().nullable().optional(), kind: z.string() }))
    .optional(),
});

const RecordSchema = z.object({
  program: z.string().nullable(),
  cohort: z.number().int().nullable(),
  courses: z.array(z.object({ code: z.string(), credits: z.number(), result: z.string(), grade: z.number().nullable(), term })),
});

const NeededCourse = z.object({ code: z.string(), inProgress: z.boolean() });
const NeededSchema = z.object({
  missingCourses: z.array(NeededCourse).default([]),
  missingOptions: z.array(z.array(NeededCourse)).default([]),
  remainingCredits: z.number().nullable().default(null),
  inProgressCredits: z.number().default(0),
});
type Needed = z.infer<typeof NeededSchema>;

const condition = z.object({ kind: z.string().optional(), subjectId: z.string().nullable().optional(), description: z.string() });
const AuditSchema = z.object({
  graduation: z.object({ status: z.enum(['done', 'not_yet']), unmet: z.array(condition), notChecked: z.array(condition) }).optional(),
  credits: z.object({ towardTotal: z.number(), inProgressTowardTotal: z.number(), totalRequired: z.number().nullable(), remaining: z.number().nullable() }).optional(),
  gpa: z.object({ accumulatedAverage: z.number().nullable(), gradedCredits: z.number() }).optional(),
  groups: z.array(NeededSchema.extend({ id: z.string(), name: z.string() })).optional(),
  combinedMinimums: z.array(NeededSchema.extend({ id: z.string(), name: z.string(), creditsMin: z.number() })).optional(),
  nextTermLoad: z.object({ term, min: z.number().nullable(), max: z.number(), minimumCitation: z.string(), maximumCitation: z.string() }).nullable().optional(),
});
type Audit = z.infer<typeof AuditSchema>;

interface GraduationCondition {
  kind: string | null;
  description: string;
  name: string | null;
  credits: number | null;
  needed: Needed | null;
}

const PlanIssueSchema = z.object({
  code: z.enum(PLAN_ISSUE_CODES),
  message: z.string(),
  citation: z.string().nullable().optional(),
  term: term.nullable().default(null),
  courseCode: z.string().nullable().default(null),
  missingCourseCodes: z.array(z.string()).default([]),
  missingOptions: z.array(z.array(z.string())).optional(),
  offeredTermNumbers: z.array(z.number().int()).default([]),
  credits: z.number().nullable().default(null),
  limit: z.number().nullable().default(null),
  requiredTerm: term.nullable().default(null),
  afterCourseCode: z.string().nullable().default(null),
  requirementName: z.string().nullable().default(null),
  plans: z.array(z.number().int().positive()).default([]),
});
type PlanIssueFact = z.infer<typeof PlanIssueSchema>;

const counts = z.object(Object.fromEntries(PLAN_ISSUE_KINDS.map((kind) => [kind, z.number().int()])) as Record<PlanIssueKind, z.ZodNumber>);
const PlannedTermSchema = z.object({ term, courseCodes: z.array(z.string()), slots: z.number().int(), credits: z.number() });
export type PlannedTerm = z.infer<typeof PlannedTermSchema>;
const CheckedPlanSchema = z.object({
  number: z.number().int().positive(),
  planId: z.string(),
  counts,
  requirementsShort: z.number().int(),
  nextPlanned: PlannedTermSchema.nullable().default(null),
});
type CheckedPlan = z.infer<typeof CheckedPlanSchema>;
export type PlanRef = Pick<CheckedPlan, 'number' | 'planId'>;
const planRef = ({ number, planId }: PlanRef): PlanRef => ({ number, planId });

const PlanIssuesSchema = z.object({ plans: z.array(CheckedPlanSchema).optional(), issues: z.array(PlanIssueSchema) });

const EngineAnswer = z.discriminatedUnion('engine', [z.object({ engine: z.literal('available'), result: z.unknown() }), z.object({ engine: z.literal('unavailable'), reason: z.enum(ENGINE_GAPS) })]);

type EngineCheck = 'audit' | 'plan';

export type EngineFact =
  | { kind: 'course'; course: z.infer<typeof CourseSchema> }
  | { kind: 'record'; program: string | null; cohort: number | null; courses: number }
  | { kind: 'record_course'; course: z.infer<typeof RecordSchema>['courses'][number] }
  | { kind: 'engine_unavailable'; what: EngineCheck; reason: EngineGap }
  | { kind: 'graduation'; graduation: { status: 'done' | 'not_yet'; unmet: GraduationCondition[]; notChecked: GraduationCondition[] } }
  | { kind: 'credits'; credits: NonNullable<z.infer<typeof AuditSchema>['credits']> }
  | { kind: 'gpa'; gpa: NonNullable<z.infer<typeof AuditSchema>['gpa']> }
  | { kind: 'term_load_range'; range: NonNullable<Audit['nextTermLoad']> }
  | { kind: 'planned_term'; plan: PlanRef; planned: PlannedTerm }
  | { kind: 'no_plan' }
  | { kind: 'plan_issue'; issue: PlanIssueFact; plans: PlanRef[] }
  | { kind: 'plan_counts'; plan: CheckedPlan }
  | { kind: 'plan_counts_cut'; count: number }
  | { kind: 'plan_issues_cut'; count: number }
  | { kind: 'graduation_summary'; status: 'done' | 'not_yet'; unmet: number; notChecked: number };

export interface IdentifiedFact {
  id: string;
  fact: EngineFact;
}

const MAX_RECORD_COURSES = 60;
export const MAX_PLAN_ISSUES = 20;
export const MAX_PLAN_LINES = 5;
const PLAN_COUNTS_PREFIX = 'plan:counts:';
export const PLANNED_TERM_PREFIX = 'plan:next_term:';
export const NO_PLAN_ID = 'plan:none';

export function courseFacts(result: unknown): IdentifiedFact[] {
  const course = CourseSchema.safeParse(result);
  return course.success ? [{ id: `course:${course.data.code}`, fact: { kind: 'course', course: course.data } }] : [];
}

export function auditFacts(record: unknown, audit: unknown): IdentifiedFact[] {
  const out: IdentifiedFact[] = [];
  const r = RecordSchema.safeParse(record);
  if (r.success) {
    out.push({ id: 'record', fact: { kind: 'record', program: r.data.program, cohort: r.data.cohort, courses: r.data.courses.length } });
    const seen = new Set<string>();
    for (const course of r.data.courses.slice(-MAX_RECORD_COURSES)) {
      const id = `record:${course.code}:${course.term.year}-${course.term.number}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ id, fact: { kind: 'record_course', course } });
    }
  }
  const answer = EngineAnswer.safeParse(audit);
  if (!answer.success) return out;
  if (answer.data.engine === 'unavailable') return [...out, { id: 'audit:unavailable', fact: { kind: 'engine_unavailable', what: 'audit', reason: answer.data.reason } }];
  const a = AuditSchema.safeParse(answer.data.result);
  if (!a.success) return out;
  if (a.data.graduation) {
    const { status, unmet, notChecked } = a.data.graduation;
    const named = withNames(a.data);
    out.push({ id: 'audit:graduation', fact: { kind: 'graduation', graduation: { status, unmet: unmet.map(named), notChecked: notChecked.map(named) } } });
  }
  if (a.data.credits) out.push({ id: 'audit:credits', fact: { kind: 'credits', credits: a.data.credits } });
  if (a.data.gpa) out.push({ id: 'audit:gpa', fact: { kind: 'gpa', gpa: a.data.gpa } });
  if (a.data.nextTermLoad) out.push({ id: 'audit:next_term_load', fact: { kind: 'term_load_range', range: a.data.nextTermLoad } });
  return out;
}

function withNames(audit: Audit): (c: z.infer<typeof condition>) => GraduationCondition {
  return ({ kind = null, subjectId = null, description }) => {
    const group = kind === 'requirement_group' ? audit.groups?.find((g) => g.id === subjectId) : undefined;
    const combined = kind === 'combined_minimum' ? audit.combinedMinimums?.find((m) => m.id === subjectId) : undefined;
    const total = kind === 'total_credits' ? (audit.credits?.totalRequired ?? null) : null;
    return { kind, description, name: group?.name ?? combined?.name ?? null, credits: combined?.creditsMin ?? total, needed: group ?? combined ?? null };
  };
}

export function planFacts(result: unknown): IdentifiedFact[] {
  const answer = EngineAnswer.safeParse(result);
  if (!answer.success) return [];
  if (answer.data.engine === 'unavailable') return [{ id: 'plan:unavailable', fact: { kind: 'engine_unavailable', what: 'plan', reason: answer.data.reason } }];
  const report = PlanIssuesSchema.safeParse(answer.data.result);
  if (!report.success) return [];
  const { plans } = report.data;
  const refOf = new Map(plans?.map((plan) => [plan.number, planRef(plan)]));
  const { shown, notShown } = citable(report.data.issues);
  const facts: IdentifiedFact[] = shown.map((issue, i) => ({
    id: `plan:issue:${i + 1}`,
    fact: { kind: 'plan_issue', issue, plans: issue.plans.flatMap((n) => refOf.get(n) ?? []) },
  }));
  if (notShown > 0) facts.push({ id: 'plan:more', fact: { kind: 'plan_issues_cut', count: notShown } });
  return [...facts, ...plannedTermFacts(plans)];
}

function plannedTermFacts(plans: CheckedPlan[] | undefined): IdentifiedFact[] {
  if (plans?.length === 0) return [{ id: NO_PLAN_ID, fact: { kind: 'no_plan' } }];
  const planned = (plans ?? []).flatMap((plan): IdentifiedFact[] =>
    plan.nextPlanned ? [{ id: `${PLANNED_TERM_PREFIX}${plan.number}`, fact: { kind: 'planned_term', plan: planRef(plan), planned: plan.nextPlanned } }] : [],
  );
  return planned.slice(0, MAX_PLAN_LINES);
}

export function planIssueReading(issue: unknown): string {
  const fact: EngineFact = { kind: 'plan_issue', issue: PlanIssueSchema.parse(issue), plans: [] };
  return JSON.stringify([renderFact(fact, 'vi'), renderFact(fact, 'en')]);
}

export function planCountFacts(result: unknown): IdentifiedFact[] {
  const answer = EngineAnswer.safeParse(result);
  if (!answer.success || answer.data.engine === 'unavailable') return [];
  const report = PlanIssuesSchema.safeParse(answer.data.result);
  if (!report.success) return [];
  return (report.data.plans ?? []).map((plan) => ({ id: `${PLAN_COUNTS_PREFIX}${plan.number}`, fact: { kind: 'plan_counts', plan } }));
}

function citable<T>(issues: readonly T[]): { shown: T[]; notShown: number } {
  const shown = issues.slice(0, MAX_PLAN_ISSUES);
  return { shown, notShown: issues.length - shown.length };
}

const ListedPlanIssues = z.object({ issues: z.array(z.unknown()) });

export function citablePlanCheck(check: unknown): unknown {
  const answer = EngineAnswer.safeParse(check);
  if (!answer.success || answer.data.engine === 'unavailable') return check;
  const report = ListedPlanIssues.safeParse(answer.data.result);
  if (!report.success) return check;
  const { shown, notShown } = citable(report.data.issues);
  return { engine: 'available', result: { issues: shown, ...(notShown > 0 && { issuesNotShown: notShown }) } };
}

export function graduationSummary({ status, unmet, notChecked }: Extract<EngineFact, { kind: 'graduation' }>['graduation']): EngineFact {
  return { kind: 'graduation_summary', status, unmet: unmet.length, notChecked: notChecked.length };
}

const hasPlanIssues = (fact: EngineFact): boolean => fact.kind === 'plan_counts' && (fact.plan.requirementsShort > 0 || PLAN_ISSUE_KINDS.some((kind) => fact.plan.counts[kind] > 0));

export function planLines(facts: readonly EngineFact[]): EngineFact[] {
  const withIssues = facts.filter(hasPlanIssues);
  const rest = withIssues.length - MAX_PLAN_LINES;
  return rest > 0 ? [...withIssues.slice(0, MAX_PLAN_LINES), { kind: 'plan_counts_cut', count: rest }] : withIssues;
}

export function planRefsOf(fact: EngineFact): PlanRef[] {
  if (fact.kind === 'plan_issue') return fact.plans;
  if (fact.kind === 'plan_counts' || fact.kind === 'planned_term') return [planRef(fact.plan)];
  return [];
}

const counted = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const grade = (value: number, language: AdvisorLanguage) => (language === 'vi' ? value.toFixed(1).replace('.', ',') : value.toFixed(1));
const termLabel = (t: { year: number; number: number }, language: AdvisorLanguage) =>
  language === 'vi' ? `học kỳ ${t.number} năm học ${t.year}–${t.year + 1}` : `term ${t.number} of ${t.year}–${t.year + 1}`;
const RESULT: Record<string, Record<AdvisorLanguage, string>> = {
  graded: { vi: 'có điểm', en: 'graded' },
  in_progress: { vi: 'đang học', en: 'in progress' },
  pass: { vi: 'đạt', en: 'passed' },
  fail: { vi: 'không đạt', en: 'failed' },
  exempt: { vi: 'miễn', en: 'exempt' },
};
const KIND: Record<string, Record<AdvisorLanguage, string>> = {
  compulsory: { vi: 'bắt buộc', en: 'compulsory' },
  elective: { vi: 'tự chọn', en: 'elective' },
};
const withKind = (group: string, kind: string): string => (group.toLowerCase().endsWith(kind) ? group : `${group} (${kind})`);
const ENGINE_GAP_TEXT: Record<Exclude<EngineGap, 'check_failed'>, Record<AdvisorLanguage, string>> = {
  onboarding_required: {
    vi: 'Bộ máy quy tắc chưa thể kiểm tra hồ sơ của bạn: bạn chưa chọn chương trình và khóa ở bước khai báo ban đầu.',
    en: 'The rule engine cannot check your record yet: choose your program and cohort in onboarding first.',
  },
  curriculum_not_found: {
    vi: 'OmniCourse chưa có chương trình đào tạo cho chương trình và khóa của bạn, nên bộ máy quy tắc chưa thể kiểm tra hồ sơ của bạn. Phòng Đào tạo có thể xác nhận.',
    en: 'OmniCourse has no curriculum for your program and cohort, so the rule engine cannot check your record. The academic affairs office can confirm.',
  },
};
const CHECK_FAILED_TEXT: Record<EngineCheck, Record<AdvisorLanguage, string>> = {
  audit: {
    vi: 'Bộ máy quy tắc chưa xét được hồ sơ của bạn lúc này: hãy mở trang Xét tốt nghiệp để xem kết quả kiểm tra.',
    en: 'The rule engine could not run your degree audit this time: open the degree audit to see the check.',
  },
  plan: {
    vi: 'Bộ máy quy tắc chưa kiểm tra được lộ trình của bạn lúc này: hãy mở trang Lộ trình để xem kết quả kiểm tra.',
    en: 'The rule engine could not check your plans this time: open the planner to see the check.',
  },
};
const KIND_COUNT: Record<PlanIssueKind, Record<AdvisorLanguage, (n: number) => string>> = {
  violation: { vi: (n) => `${n} vi phạm`, en: (n) => counted(n, 'violation', 'violations') },
  flag: { vi: (n) => `${n} cần xem lại`, en: (n) => `${n} worth a look` },
  unknown: { vi: (n) => `${n} chưa ghi nhận`, en: (n) => `${n} not recorded yet` },
};
const REQUIREMENTS_SHORT: Record<AdvisorLanguage, (n: number) => string> = {
  vi: (n) => `${n} yêu cầu còn thiếu`,
  en: (n) => `${counted(n, 'requirement', 'requirements')} still short`,
};
const planCounts = ({ counts, requirementsShort }: CheckedPlan, language: AdvisorLanguage) => {
  const placed = PLAN_ISSUE_KINDS.map((kind) => KIND_COUNT[kind][language](counts[kind])).join(', ');
  return requirementsShort > 0 ? `${placed}; ${REQUIREMENTS_SHORT[language](requirementsShort)}` : placed;
};
const creditRange = ({ min, max }: { min: number | null; max: number }, language: AdvisorLanguage) =>
  language === 'vi'
    ? min === null ? `tối đa ${max} tín chỉ` : `từ ${min} đến ${max} tín chỉ`
    : min === null ? `at most ${max} credits` : `${min} to ${max} credits`;
const rangeCitations = ({ min, minimumCitation, maximumCitation }: NonNullable<Audit['nextTermLoad']>) =>
  [...new Set([...(min === null ? [] : [minimumCitation]), maximumCitation])].join('; ');
const atTerm = (i: PlanIssueFact) => (i.term ? termLabel(i.term, 'vi') : 'học kỳ đó');
const requiredTermVi = (i: PlanIssueFact) => (i.requiredTerm ? termLabel(i.requiredTerm, 'vi') : 'học kỳ được phép');
const PETITION_VI = `Được phép nếu có đơn được duyệt (${CITATIONS.capPetition}).`;
const BELOW_MINIMUM_WARNING_VI = `Đăng ký dưới mức tối thiểu cần có văn bản chấp thuận của trường, qua đơn được khoa ủng hộ và Hiệu trưởng duyệt (${CITATIONS.capPetition}).`;
const PLAN_ISSUE_VI: Record<PlanIssueCode, (i: PlanIssueFact) => string> = {
  prerequisite_not_met: (i) => `${i.courseCode} cần học xong ${i.missingCourseCodes.join(', ')} trước ${atTerm(i)}.`,
  prerequisites_not_recorded: (i) => `${i.courseCode}: chưa ghi nhận môn tiên quyết, nên chưa kiểm tra.`,
  not_offered: (i) => `${i.courseCode} không mở ở học kỳ ${i.term?.number ?? '?'}; chỉ mở ở học kỳ ${i.offeredTermNumbers.join(', ')}.`,
  offering_terms_not_recorded: (i) => `${i.courseCode}: chưa ghi nhận học kỳ mở môn, nên chưa kiểm tra.`,
  load_below_minimum: (i) => `${atTerm(i)} có ${i.credits} tín chỉ, dưới mức tối thiểu ${i.limit} tín chỉ. ${BELOW_MINIMUM_WARNING_VI}`,
  load_above_maximum: (i) => `${atTerm(i)} có ${i.credits} tín chỉ, vượt mức tối đa ${i.limit} tín chỉ. ${PETITION_VI}`,
  caps_not_checked: (i) => `Chưa ghi nhận loại hình đào tạo của chương trình, nên chưa kiểm tra giới hạn tín chỉ của ${atTerm(i)}.`,
  load_not_checked: (i) => `Có môn chưa rõ số tín chỉ, nên ${atTerm(i)} có ít nhất ${i.credits ?? 0} tín chỉ; chưa kiểm tra giới hạn tín chỉ.`,
  placed_twice: (i) => `${i.courseCode} được xếp ở nhiều học kỳ, kể cả ${atTerm(i)}; mỗi môn chỉ xếp một lần.`,
  already_passed: (i) => `${i.courseCode} đã đạt trước ${atTerm(i)}: học lại là cải thiện điểm, và điểm lần học sau cùng là điểm chính thức kể cả khi thấp hơn.`,
  already_in_progress: (i) => `${i.courseCode} đang học trước ${atTerm(i)} và kế hoạch coi như sẽ đạt: học lại để cải thiện điểm, hoặc học lại nếu trượt.`,
  not_in_curriculum: (i) => `${i.courseCode} không thuộc chương trình đào tạo này, nên không tính cho yêu cầu nào.`,
  credits_not_recorded: (i) => `${i.courseCode} không có trong danh mục học phần, nên chưa rõ số tín chỉ và không tính vào số tín chỉ của ${atTerm(i)}.`,
  requirement_not_covered: (i) =>
    i.missingOptions?.length
      ? `Khi hoàn tất kế hoạch, ${i.requirementName ?? 'nhóm tốt nghiệp'} vẫn cần hoàn thành một phương án: ${i.missingOptions.map((codes) => codes.join(' + ')).join(' hoặc ')}.`
      : `Khi hoàn tất kế hoạch, ${i.requirementName ?? 'tổng số tín chỉ của khóa'} vẫn còn thiếu` +
        (i.limit === null ? '' : `: ${i.credits ?? 0}/${i.limit} tín chỉ`) +
        (i.missingCourseCodes.length ? `; chưa xếp ${i.missingCourseCodes.join(', ')}.` : '.'),
  past_term_no_attempt: (i) => `${i.courseCode} xếp ở ${atTerm(i)}, học kỳ đã qua, nhưng bảng điểm không có lần học nào từ học kỳ đó trở đi, nên lần xếp này không được tính là đã đạt.`,
  before_earliest_term: (i) => `${i.courseCode} chỉ được học từ ${requiredTermVi(i)} trở đi đối với khóa của bạn, nên không xếp ở ${atTerm(i)}.`,
  not_directly_after: (i) => `${i.courseCode} phải học ngay học kỳ sau ${i.afterCourseCode}, tức ${requiredTermVi(i)}, không phải ${atTerm(i)}.`,
  registration_credits_below_minimum: (i) =>
    `Để học ${i.courseCode} ở ${atTerm(i)}, khi đăng ký ở học kỳ trước đó bạn cần ít nhất ${i.limit} tín chỉ tích lũy đã hoàn thành; theo kế hoạch bạn mới có ${i.credits ?? 0} tín chỉ.`,
};
export const FIXED_CONDITION_VI: Record<string, string> = {
  no_prosecution_or_suspension: 'Không bị truy cứu trách nhiệm hình sự hoặc đang bị kỷ luật đình chỉ học tập',
  defence_education_certificate: 'Chứng chỉ Giáo dục quốc phòng - An ninh',
  foreign_language_standard: 'Chuẩn ngoại ngữ của trường',
  it_standard: 'Chuẩn tin học của chương trình',
  study_time_limit: 'Hoàn thành trong thời gian học tối đa',
} satisfies Record<FixedConditionKind, string>;

interface NeededWords {
  or: string;
  options: (codes: string) => string;
  optionTaking: (code: string) => string;
  missing: (codes: string) => string;
  taking: (codes: string) => string;
  toGo: (credits: number) => string;
  inProgress: (credits: number) => string;
}

const NEEDED_TEXT: Record<AdvisorLanguage, NeededWords> = {
  vi: {
    or: ' hoặc ',
    options: (codes) => `cần hoàn thành một phương án: ${codes}`,
    optionTaking: (code) => `${code} (đang học)`,
    missing: (codes) => `còn thiếu ${codes}`,
    taking: (codes) => `đang học ${codes}`,
    toGo: (credits) => `còn ${credits} tín chỉ`,
    inProgress: (credits) => `đang học ${credits} tín chỉ`,
  },
  en: {
    or: ' or ',
    options: (codes) => `one option to complete: ${codes}`,
    optionTaking: (code) => `${code} (in progress)`,
    missing: (codes) => `still needs ${codes}`,
    taking: (codes) => `in progress: ${codes}`,
    toGo: (credits) => `${counted(credits, 'credit', 'credits')} to go`,
    inProgress: (credits) => `${counted(credits, 'credit', 'credits')} in progress`,
  },
};

function neededText({ missingCourses, missingOptions, remainingCredits, inProgressCredits }: Needed, language: AdvisorLanguage): string {
  const m = NEEDED_TEXT[language];
  const optionText = (courses: Needed['missingCourses']) => courses.map((c) => (c.inProgress ? m.optionTaking(c.code) : c.code)).join(' + ');
  if (missingOptions.length) return m.options(missingOptions.map(optionText).join(m.or));
  const codesOf = (inProgress: boolean) => missingCourses.filter((c) => c.inProgress === inProgress).map((c) => c.code).join(', ');
  const [missing, taking] = [codesOf(false), codesOf(true)];
  const parts = missingCourses.length
    ? [missing && m.missing(missing), taking && m.taking(taking)]
    : [remainingCredits && m.toGo(remainingCredits), inProgressCredits && m.inProgress(inProgressCredits)];
  return parts.filter(Boolean).join('; ');
}

function conditionText(c: GraduationCondition, language: AdvisorLanguage): string {
  const needed = c.needed ? neededText(c.needed, language) : '';
  return needed ? `${conditionName(c, language)} (${needed})` : conditionName(c, language);
}

function conditionName(c: GraduationCondition, language: AdvisorLanguage): string {
  if (language === 'en') return c.description;
  if (c.kind === 'requirement_group' && c.name !== null) return `Nhóm học phần "${c.name}"`;
  if (c.kind === 'combined_minimum' && c.name !== null) return `"${c.name}": tối thiểu ${c.credits} tín chỉ`;
  if (c.kind === 'total_credits') return c.credits === null ? 'Tổng tín chỉ của khóa chưa được ghi nhận' : `Tích lũy tối thiểu ${c.credits} tín chỉ của khóa`;
  return FIXED_CONDITION_VI[c.kind ?? ''] ?? c.description;
}

const NONE: Record<AdvisorLanguage, string> = { vi: 'không có', en: 'none' };
const list = (items: string[], language: AdvisorLanguage) => (items.length ? items.join('; ') : NONE[language]);
const bullets = (items: string[], language: AdvisorLanguage) => (items.length ? items : [NONE[language]]).map((item) => `• ${item}`);

export function plainText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[\p{Cc}\s\u2028\u2029]+/gu, ' ')
    .trim();
}

export function factLines(fact: EngineFact, language: AdvisorLanguage): string[] {
  return [renderTemplate(fact, language)].flat().map(plainText);
}

export function renderFact(fact: EngineFact, language: AdvisorLanguage): string {
  return factLines(fact, language).join(' ');
}

function renderTemplate(fact: EngineFact, language: AdvisorLanguage): string | string[] {
  const vi = language === 'vi';
  switch (fact.kind) {
    case 'course': {
      const c = fact.course;
      const name = vi || !c.nameEn ? c.nameVi : `${c.nameEn} (${c.nameVi})`;
      const groups = (c.memberships ?? []).map((m) => {
        const group = (!vi && m.requirementGroupNameEn) || m.requirementGroupName;
        return `${m.programCode} ${vi ? 'khóa' : 'cohort'} ${m.cohortYear}: ${withKind(group, KIND[m.kind]?.[language] ?? m.kind)}`;
      });
      return vi
        ? `Danh mục học phần: ${c.code} ${name}, ${c.credits} tín chỉ. Thuộc: ${list(groups, language)}.`
        : `Course catalogue: ${c.code} ${name}, ${c.credits} credits. Listed in: ${list(groups, language)}.`;
    }
    case 'record':
      return vi
        ? `Hồ sơ của bạn: chương trình ${fact.program ?? 'chưa khai báo'}, khóa ${fact.cohort ?? 'chưa khai báo'}, ${fact.courses} lượt học phần trong bảng điểm.`
        : `Your record: program ${fact.program ?? 'not given'}, cohort ${fact.cohort ?? 'not given'}, ${fact.courses} course entries on the transcript.`;
    case 'record_course': {
      const c = fact.course;
      const result = RESULT[c.result]?.[language] ?? c.result;
      const g = c.grade === null ? '' : vi ? `, điểm ${grade(c.grade, language)}` : `, grade ${grade(c.grade, language)}`;
      return vi
        ? `Bảng điểm của bạn: ${c.code}, ${c.credits} tín chỉ, ${termLabel(c.term, language)}, ${result}${g}.`
        : `Your transcript: ${c.code}, ${c.credits} credits, ${termLabel(c.term, language)}, ${result}${g}.`;
    }
    case 'engine_unavailable':
      return fact.reason === 'check_failed' ? CHECK_FAILED_TEXT[fact.what][language] : ENGINE_GAP_TEXT[fact.reason][language];
    case 'graduation': {
      const g = fact.graduation;
      const unmet = g.unmet.map((c) => conditionText(c, language));
      const unchecked = g.notChecked.map((c) => conditionText(c, language));
      if (g.status === 'not_yet') {
        return vi
          ? ['Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất. Điều kiện chưa đạt:', ...bullets(unmet, language), `Điều kiện bộ máy không kiểm tra được: ${list(unchecked, language)}.`]
          : ['Degree audit (rule engine): not complete. Conditions not met:', ...bullets(unmet, language), `Conditions the engine cannot check: ${list(unchecked, language)}.`];
      }
      return vi
        ? `Bảng xét tốt nghiệp (bộ máy quy tắc): mọi điều kiện bộ máy kiểm tra được đều đạt. Nhà trường vẫn xét các điều kiện bộ máy không kiểm tra được: ${list(unchecked, language)}.`
        : `Degree audit (rule engine): every condition the engine can check is met. The school still checks the conditions the engine cannot: ${list(unchecked, language)}.`;
    }
    case 'credits': {
      const c = fact.credits;
      const of = c.totalRequired === null ? '' : vi ? ` trên ${c.totalRequired}` : ` of ${c.totalRequired}`;
      return vi
        ? `Bảng xét tốt nghiệp (bộ máy quy tắc): ${c.towardTotal}${of} tín chỉ tính vào tổng của chương trình; ${c.inProgressTowardTotal} tín chỉ đang học.`
        : `Degree audit (rule engine): ${c.towardTotal}${of} credits count toward the program total; ${c.inProgressTowardTotal} credits in progress.`;
    }
    case 'gpa':
      return fact.gpa.accumulatedAverage === null
        ? vi
          ? 'Bảng xét tốt nghiệp (bộ máy quy tắc): chưa có điểm trung bình tích lũy.'
          : 'Degree audit (rule engine): no accumulated average yet.'
        : vi
          ? `Bảng xét tốt nghiệp (bộ máy quy tắc): điểm trung bình tích lũy ${fact.gpa.accumulatedAverage.toFixed(2).replace('.', ',')} trên ${fact.gpa.gradedCredits} tín chỉ có điểm.`
          : `Degree audit (rule engine): accumulated average ${fact.gpa.accumulatedAverage.toFixed(2)} over ${fact.gpa.gradedCredits} graded credits.`;
    case 'planned_term': {
      const { term, courseCodes, slots, credits } = fact.planned;
      const held = [...courseCodes, ...(slots > 0 ? [vi ? `${slots} chỗ tự chọn` : counted(slots, 'elective slot', 'elective slots')] : [])].join(', ');
      return vi
        ? `Kế hoạch đã lưu của bạn: ${termLabel(term, language)} có ${held} (${credits} tín chỉ).`
        : `Your saved plan: ${termLabel(term, language)} holds ${held} (${counted(credits, 'credit', 'credits')}).`;
    }
    case 'no_plan':
      return vi ? 'Bạn chưa lưu kế hoạch nào: mở trang Lộ trình để tạo một kế hoạch.' : 'You have no saved plan yet: open the planner to make one.';
    case 'plan_issue': {
      const i = fact.issue;
      const text = vi ? PLAN_ISSUE_VI[i.code](i) : i.message;
      return `${vi ? 'Kiểm tra lộ trình (bộ máy quy tắc)' : 'Plan check (rule engine)'}: ${text}${i.citation ? ` (${i.citation})` : ''}`;
    }
    case 'plan_counts':
      return vi
        ? `Kiểm tra lộ trình (bộ máy quy tắc): ${planCounts(fact.plan, language)}: mở trang Lộ trình để xem danh sách.`
        : `Plan check (rule engine): ${planCounts(fact.plan, language)}: open the planner for the list.`;
    case 'plan_counts_cut':
      return vi
        ? `Kiểm tra lộ trình (bộ máy quy tắc): …và ${fact.count} kế hoạch khác có vấn đề: mở trang Lộ trình để xem danh sách.`
        : `Plan check (rule engine): …and ${counted(fact.count, 'more plan', 'more plans')} with issues: open the planner for the list.`;
    case 'term_load_range': {
      const r = fact.range;
      return vi
        ? `Giới hạn tín chỉ (bộ máy quy tắc): ${termLabel(r.term, language)} được đăng ký ${creditRange(r, language)} (${rangeCitations(r)}).`
        : `Credit limits (rule engine): for ${termLabel(r.term, language)} you may register ${creditRange(r, language)} (${rangeCitations(r)}).`;
    }
    case 'graduation_summary': {
      if (fact.status === 'not_yet') {
        return vi
          ? `Bảng xét tốt nghiệp (bộ máy quy tắc): chưa hoàn tất, ${fact.unmet} điều kiện chưa đạt: mở trang Xét tốt nghiệp để xem danh sách.`
          : `Degree audit (rule engine): not complete, ${counted(fact.unmet, 'condition', 'conditions')} not met: open the degree audit for the list.`;
      }
      return vi
        ? `Bảng xét tốt nghiệp (bộ máy quy tắc): mọi điều kiện bộ máy kiểm tra được đều đạt; nhà trường vẫn xét ${fact.notChecked} điều kiện bộ máy không kiểm tra được: mở trang Xét tốt nghiệp để xem danh sách.`
        : `Degree audit (rule engine): every condition the engine can check is met; the school still checks ${counted(fact.notChecked, 'condition', 'conditions')} the engine cannot: open the degree audit for the list.`;
    }
    case 'plan_issues_cut':
      return vi
        ? `Kiểm tra lộ trình (bộ máy quy tắc): …và ${fact.count} vấn đề khác: mở trang Lộ trình để xem tất cả.`
        : `Plan check (rule engine): …and ${fact.count} more: open the planner to see every plan issue.`;
  }
}
