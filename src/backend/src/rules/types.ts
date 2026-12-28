import type { RequirementGroupKind, TrainingType } from '../curriculum/curriculum-rules.js';
import type { Term } from '../terms/term.js';
import type { TranscriptResult } from '../transcript/transcript-entry.js';
import type { CapViolation, CreditCaps, TermKind } from './credit-caps.js';
import type { Classification } from './grades.js';

export const TRANSCRIPT_COURSE_STATUSES = ['passed', 'in_progress', 'failed'] as const;
export type TranscriptCourseStatus = (typeof TRANSCRIPT_COURSE_STATUSES)[number];

export const COURSE_STATUSES = [...TRANSCRIPT_COURSE_STATUSES, 'not_taken', 'counted_in_other_group'] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export interface CourseCoverage {
  code: string;
  nameVi: string;
  nameEn: string | null;
  credits: number;
  countsTowardTotal: boolean;
  countsTowardGpa: boolean;
  status: CourseStatus;
  result: TranscriptResult | null;
  grade: number | null;
  countedInGroupId: string | null;
}

export interface GroupOptionCoverage {
  courseCodes: string[];
  passed: boolean;
  started: boolean;
}

export interface GroupCoverage {
  id: string;
  name: string;
  nameEn: string | null;
  kind: RequirementGroupKind;
  requiredCredits: number | null;
  passedCredits: number;
  inProgressCredits: number;
  overflowInCredits: number;
  overflowOutCredits: number;
  overflowToGroupId: string | null;
  remainingCredits: number | null;
  met: boolean;
  options: GroupOptionCoverage[];
  courses: CourseCoverage[];
}

export type TermCourseCoverage = Pick<CourseCoverage, 'code' | 'credits' | 'status' | 'grade'>;

export type TermGroupCoverage = Pick<GroupCoverage, 'id' | 'passedCredits' | 'inProgressCredits' | 'overflowInCredits' | 'remainingCredits'> & {
  courses: TermCourseCoverage[];
};

export interface CombinedMinimumCoverage {
  id: string;
  name: string;
  creditsMin: number;
  officialNotes: string | null;
  groupIds: string[];
  credits: number;
  inProgressCredits: number;
  remainingCredits: number;
  met: boolean;
}

export type TermCombinedMinimumCoverage = Pick<CombinedMinimumCoverage, 'id' | 'credits' | 'inProgressCredits' | 'remainingCredits'>;

export interface UnmatchedCourse {
  code: string;
  name: string;
  credits: number;
  result: TranscriptResult | null;
  grade: number | null;
  passed: boolean;
  inProgress: boolean;
}

export interface CreditSummary {
  accumulated: number;
  towardTotal: number;
  inProgressTowardTotal: number;
  totalRequired: number | null;
  remaining: number | null;
  yearLevel: 1 | 2 | 3 | 4;
}

export interface GpaSummary {
  average: number | null;
  accumulatedAverage: number | null;
  accumulatedAverageFourPoint: number | null;
  classification: Classification | null;
  gradedCredits: number;
}

export interface TermAttempt {
  code: string;
  name: string;
  credits: number;
  result: TranscriptResult;
  grade: number | null;
  passed: boolean;
  inProgress: boolean;
  requirementGroupId: string | null;
}

export interface TermSummary {
  term: Term;
  kind: TermKind | null;
  credits: number;
  loadCredits: number;
  passedCredits: number;
  average: number | null;
  accumulatedAverage: number | null;
  cumulativeAccumulatedAverage: number | null;
  cumulativeAccumulatedAverageChange: number | null;
  cumulativeAccumulatedCredits: number;
  cumulativeTowardTotal: number;
  cumulativeYearLevel: 1 | 2 | 3 | 4;
  cumulativeClassification: Classification | null;
  cumulativeRemaining: number | null;
  cumulativeGroups: TermGroupCoverage[];
  cumulativeCombinedMinimums: TermCombinedMinimumCoverage[];
  failedCourseCodes: string[];
  inProgressCourseCodes: string[];
  caps: CreditCaps | null;
  capViolations: CapViolation[];
  attempts: TermAttempt[];
}

export const GRADUATION_STATUSES = ['done', 'not_yet'] as const;
export type GraduationVerdict = (typeof GRADUATION_STATUSES)[number];

export const CONDITION_STATUSES = ['met', 'not_met', 'not_checked'] as const;
export type ConditionStatus = (typeof CONDITION_STATUSES)[number];

export interface GraduationCondition {
  id: string;
  kind: GraduationConditionKind;
  subjectId: string | null;
  description: string;
  citation: string;
  status: ConditionStatus;
}

export interface GraduationStatus {
  status: GraduationVerdict;
  met: GraduationCondition[];
  unmet: GraduationCondition[];
  notChecked: GraduationCondition[];
}

export const AUDIT_WARNING_CODES = ['credits_differ', 'same_term_attempts', 'not_in_curriculum'] as const;
export type AuditWarningCode = (typeof AUDIT_WARNING_CODES)[number];

export interface AuditWarning {
  code: AuditWarningCode;
  courseCode: string;
  message: string;
  transcriptCredits: number[] | null;
  curriculumCredits: number | null;
}

export interface DegreeAudit {
  programCode: string;
  trainingType: TrainingType | null;
  cohortYear: number;
  curriculumCode: string;
  asOfTerm: Term | null;
  credits: CreditSummary;
  gpa: GpaSummary;
  terms: TermSummary[];
  groups: GroupCoverage[];
  combinedMinimums: CombinedMinimumCoverage[];
  unmatchedCourses: UnmatchedCourse[];
  graduation: GraduationStatus;
  warnings: AuditWarning[];
  registration: CourseRegistrationStatus[];
}

export type RequirementCoverage = Pick<DegreeAudit, 'credits' | 'groups' | 'combinedMinimums' | 'graduation'>;

export interface CourseRegistrationStatus {
  courseCode: string;
  isInternship: boolean;
  earliestTerm: Term | null;
  directlyAfterCourseCode: string | null;
  creditMinimum: number | null;
  creditMinimumFrom: Term | null;
  credits: number | null;
  creditStatus: RegistrationCreditStatus | null;
  citation: string;
}

export const REGISTRATION_CREDIT_STATUSES = ['met', 'not_met'] as const;
export type RegistrationCreditStatus = (typeof REGISTRATION_CREDIT_STATUSES)[number];

export type RulesUnavailable = { status: 'onboarding_required' } | { status: 'curriculum_not_found'; programCode: string; cohortYear: number };

export type AuditOutcome = { status: 'ok'; audit: DegreeAudit } | RulesUnavailable;

export const AUDIT_UNAVAILABLE_CODES = ['onboarding_required', 'curriculum_not_found'] as const satisfies readonly RulesUnavailable['status'][];

const REGULATION = 'QĐ 1175/QĐ-KHTN';

export const CITATIONS = {
  prerequisite: `${REGULATION} Điều 3.1.c`,
  offering: `${REGULATION} Điều 6.5, 7.1.a`,
  termLoad: `${REGULATION} Điều 7.1.b`,
  creditCaps: `${REGULATION} Điều 7.2`,
  letter1856TermMinimum: 'CV 1856/KHTN-ĐT, QĐ 3087/QĐ-KHTN Điều 7.6.a',
  capPetition: `${REGULATION} Điều 7.2.b`,
  passingGrade: `${REGULATION} Điều 11.4`,
  gradeImprovement: `${REGULATION} Điều 14.2`,
  curriculum: `${REGULATION} Điều 15.1`,
  noProsecution: `${REGULATION} Điều 17.3.a`,
  graduation: `${REGULATION} Điều 17.3.b`,
  defenceEducation: `${REGULATION} Điều 17.3.c`,
  foreignLanguage: `${REGULATION} Điều 17.3.d`,
  itStandard: `${REGULATION} Điều 17.3.e`,
  studyTimeLimit: `${REGULATION} Điều 2.7`,
  planModel: 'Quy tắc lập kế hoạch của OmniCourse',
  curriculumTermsEarliestTerm: 'Chương trình đào tạo: Kế hoạch giảng dạy',
  curriculumTermsRightAfter: 'Chương trình đào tạo: Kiến thức tốt nghiệp; thông báo của Bộ phận Giáo vụ',
  graduationProjectCredits: 'Thông báo CTĐA 19/11/2026',
} as const;

export const FIXED_CONDITIONS = {
  no_prosecution_or_suspension: { description: 'Not being prosecuted, and not serving a suspension, at the time of graduation review', citation: CITATIONS.noProsecution },
  defence_education_certificate: { description: 'The Giáo dục quốc phòng - An ninh certificate (passing the courses is checked with their group)', citation: CITATIONS.defenceEducation },
  foreign_language_standard: { description: "The school's foreign-language standard", citation: CITATIONS.foreignLanguage },
  it_standard: { description: 'The IT standard set by the curriculum', citation: CITATIONS.itStandard },
  study_time_limit: { description: 'Finishing within the maximum study time', citation: CITATIONS.studyTimeLimit },
} as const satisfies Record<string, Pick<GraduationCondition, 'description' | 'citation'>>;

export type FixedConditionKind = keyof typeof FIXED_CONDITIONS;
export const FIXED_CONDITION_KINDS = Object.keys(FIXED_CONDITIONS) as readonly FixedConditionKind[];

export const GRADUATION_CONDITION_KINDS = ['requirement_group', 'combined_minimum', 'total_credits', ...FIXED_CONDITION_KINDS] as const;
export type GraduationConditionKind = (typeof GRADUATION_CONDITION_KINDS)[number];

export const PLACEMENT_KINDS = ['course', 'slot'] as const;
export type PlacementKind = (typeof PLACEMENT_KINDS)[number];

export interface Placement {
  kind: PlacementKind;
  courseCode: string | null;
  requirementGroupId: string | null;
  credits: number | null;
}

export interface BoardTerm {
  term: Term;
  placements: Placement[];
}

export const PLAN_ISSUE_KINDS = ['violation', 'flag', 'unknown'] as const;
export type PlanIssueKind = (typeof PLAN_ISSUE_KINDS)[number];

interface PlanIssueFacts {
  kind: PlanIssueKind;
  needsTranscript: boolean;
  usualCitation: string | null;
  explanation: string;
}

export const PLAN_ISSUE_TABLE = {
  prerequisite_not_met: { kind: 'violation', needsTranscript: true, usualCitation: CITATIONS.prerequisite, explanation: 'a prerequisite is not passed, in progress or placed before the term' },
  prerequisites_not_recorded: { kind: 'unknown', needsTranscript: false, usualCitation: CITATIONS.prerequisite, explanation: 'the curriculum has no prerequisite list for the course' },
  not_offered: { kind: 'violation', needsTranscript: false, usualCitation: CITATIONS.offering, explanation: 'the course is taught only in the terms of `offeredTermNumbers`' },
  offering_terms_not_recorded: { kind: 'unknown', needsTranscript: false, usualCitation: CITATIONS.offering, explanation: 'the curriculum has no offering terms for the course' },
  load_below_minimum: { kind: 'flag', needsTranscript: false, usualCitation: null, explanation: 'a petition allows it, Điều 7.2.b' },
  load_above_maximum: { kind: 'flag', needsTranscript: false, usualCitation: null, explanation: 'a petition allows it, Điều 7.2.b' },
  caps_not_checked: { kind: 'unknown', needsTranscript: false, usualCitation: CITATIONS.creditCaps, explanation: 'the training type of the program, which sets the caps, is not recorded' },
  load_not_checked: { kind: 'unknown', needsTranscript: false, usualCitation: null, explanation: 'a course of the term has unknown credits, so the load is at least `credits`' },
  placed_twice: { kind: 'violation', needsTranscript: false, usualCitation: CITATIONS.planModel, explanation: 'the plan already places the course' },
  already_passed: { kind: 'flag', needsTranscript: true, usualCitation: CITATIONS.gradeImprovement, explanation: 'a grade improvement, Điều 14.2' },
  already_in_progress: { kind: 'flag', needsTranscript: true, usualCitation: CITATIONS.gradeImprovement, explanation: 'in progress in an earlier term; the plan assumes it passes' },
  not_in_curriculum: { kind: 'flag', needsTranscript: false, usualCitation: CITATIONS.curriculum, explanation: 'no requirement group lists the course, so it counts toward nothing' },
  credits_not_recorded: { kind: 'unknown', needsTranscript: false, usualCitation: CITATIONS.termLoad, explanation: 'the course is not in the catalog, so the load leaves its credits out' },
  requirement_not_covered: { kind: 'violation', needsTranscript: true, usualCitation: CITATIONS.graduation, explanation: 'with the plan completed, a requirement group, a combined minimum or the cohort total is short' },
  past_term_no_attempt: { kind: 'flag', needsTranscript: true, usualCitation: CITATIONS.passingGrade, explanation: 'placed in a term before the current one with no transcript attempt in that term or later, so not counted as passed, Điều 11.4' },
  before_earliest_term: { kind: 'violation', needsTranscript: false, usualCitation: CITATIONS.curriculumTermsEarliestTerm, explanation: 'placed before the earliest term of the course for the cohort, ADR 0022' },
  not_directly_after: { kind: 'violation', needsTranscript: true, usualCitation: CITATIONS.curriculumTermsRightAfter, explanation: 'not in the term right after the course it must follow, ADR 0022' },
  registration_credits_below_minimum: { kind: 'violation', needsTranscript: true, usualCitation: CITATIONS.graduationProjectCredits, explanation: 'registered, in the term before the placement, with fewer accumulated credits finished than the curriculum asks, from the term the minimum applies to; `credits` against `limit`, ADR 0022' },
} as const satisfies Record<string, PlanIssueFacts>;

export type PlanIssueCode = keyof typeof PLAN_ISSUE_TABLE;
export const PLAN_ISSUE_CODES = Object.keys(PLAN_ISSUE_TABLE) as readonly PlanIssueCode[];

export interface PlanIssue {
  code: PlanIssueCode;
  kind: PlanIssueKind;
  term: Term | null;
  position: number | null;
  courseCode: string | null;
  requirementGroupId: string | null;
  combinedMinimumId: string | null;
  missingCourseCodes: string[];
  missingOptions?: string[][];
  offeredTermNumbers: number[];
  credits: number | null;
  limit: number | null;
  requiredTerm: Term | null;
  afterCourseCode: string | null;
  citation: string;
  message: string;
}

export interface PlanTermLoad {
  term: Term;
  kind: TermKind | null;
  credits: number;
  caps: CreditCaps | null;
}

export type PlanGroupCoverage = Pick<GroupCoverage, 'id' | 'name' | 'nameEn' | 'kind' | 'requiredCredits' | 'remainingCredits' | 'met'> & {
  credits: number;
  missingOptions?: string[][];
};

export type PlanCombinedMinimumCoverage = Pick<CombinedMinimumCoverage, 'id' | 'name' | 'creditsMin' | 'credits' | 'remainingCredits' | 'met'>;

export interface PlanCoverage {
  groups: PlanGroupCoverage[];
  combinedMinimums: PlanCombinedMinimumCoverage[];
  totalRequired: number | null;
  totalCredits: number;
  totalRemaining: number | null;
  graduation: GraduationVerdict;
}

export interface PlanIssuesReport {
  planId: string;
  trainingType: TrainingType | null;
  terms: PlanTermLoad[];
  issues: PlanIssue[];
  coverage: PlanCoverage;
}

export interface PlanUnderCheck {
  id: string;
  curriculum: { id: string };
  terms: readonly BoardTerm[];
}

export const COURSE_READINESS_STATES = ['available', 'locked'] as const;
export type CourseReadiness = (typeof COURSE_READINESS_STATES)[number];

export interface CourseStandingItem {
  code: string;
  transcriptStatus: TranscriptCourseStatus | null;
  readiness: CourseReadiness | null;
  missingPrerequisites: string[];
}

export interface CurriculumStanding {
  courses: CourseStandingItem[];
}
