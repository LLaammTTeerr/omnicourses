import { segment } from '../api.js';
import { requestAsUser } from '../auth/store.js';
import { AUDIT_UNAVAILABLE_CODES, type CreditCaps } from '../audit/api.js';
import type { RequirementGroupKind, TrainingType } from '../curriculum/api.js';
import type { Onboarding } from '../onboarding/api.js';
import type { Term } from '../terms.js';

export const PLACEMENT_KINDS = ['course', 'slot'] as const;
export type PlacementKind = (typeof PLACEMENT_KINDS)[number];

export interface Placement {
  kind: PlacementKind;
  courseCode?: string | null;
  requirementGroupId?: string | null;
  credits?: number | null;
}

export interface PlanTerm {
  term: Term;
  placements: Placement[];
}

export interface PlanCurriculum {
  id: string;
  code: string;
  programCode: string;
  cohortYear: number;
}

export interface PlanSummary {
  id: string;
  name: string;
  curriculum: PlanCurriculum;
  createdAt: string;
  updatedAt: string;
}

export interface Plan extends PlanSummary {
  terms: PlanTerm[];
}

export interface PlanPreview {
  termCount: number;
  courseCount: number;
  slotCount: number;
  firstTerm: Term | null;
  lastTerm: Term | null;
}

export interface PlanListItem extends PlanSummary {
  preview: PlanPreview;
}

export interface PlanList {
  plans: PlanListItem[];
}

export interface CreatePlanBody {
  name: string;
  programCode: string;
  cohortYear: number;
  terms?: PlanTerm[];
}

export interface RenamePlanBody {
  name: string;
}

export interface DuplicatePlanBody {
  name?: string;
}

export interface PlanBoardBody {
  terms: PlanTerm[];
}

export interface SavePlanBoardBody extends PlanBoardBody {
  expectedUpdatedAt?: string;
}

export const PLAN_CHANGED = 'plan_changed';

export const PLAN_ISSUE_CODES = [
  'prerequisite_not_met',
  'prerequisites_not_recorded',
  'not_offered',
  'offering_terms_not_recorded',
  'load_below_minimum',
  'load_above_maximum',
  'caps_not_checked',
  'load_not_checked',
  'placed_twice',
  'already_passed',
  'already_in_progress',
  'not_in_curriculum',
  'credits_not_recorded',
  'requirement_not_covered',
  'past_term_no_attempt',
  'before_earliest_term',
  'not_directly_after',
  'registration_credits_below_minimum',
] as const;
export type PlanIssueCode = (typeof PLAN_ISSUE_CODES)[number];

export const PLAN_ISSUE_KINDS = ['violation', 'flag', 'unknown'] as const;
export type PlanIssueKind = (typeof PLAN_ISSUE_KINDS)[number];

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

export type { CreditCaps };

export const TERM_KINDS = ['main', 'summer'] as const;
export type TermKind = (typeof TERM_KINDS)[number];

export interface PlanTermLoad {
  term: Term;
  kind: TermKind | null;
  credits: number;
  caps: CreditCaps | null;
}

export interface PlanGroupCoverage {
  id: string;
  name: string;
  nameEn: string | null;
  kind: RequirementGroupKind;
  requiredCredits: number | null;
  credits: number;
  remainingCredits: number | null;
  missingOptions?: string[][];
  met: boolean;
}

export interface PlanCombinedMinimumCoverage {
  id: string;
  name: string;
  creditsMin: number;
  credits: number;
  remainingCredits: number;
  met: boolean;
}

export interface PlanCoverage {
  groups: PlanGroupCoverage[];
  combinedMinimums: PlanCombinedMinimumCoverage[];
  totalRequired: number | null;
  totalCredits: number;
  totalRemaining: number | null;
  graduation: 'done' | 'not_yet';
}

export interface PlanIssues {
  planId: string;
  trainingType: TrainingType | null;
  terms: PlanTermLoad[];
  issues: PlanIssue[];
  coverage: PlanCoverage;
}

const path = (id: string) => `/plans/${segment(id)}`;

export const fetchPlans = () => requestAsUser<PlanList>('GET', '/plans');

export const createPlan = (body: CreatePlanBody) => requestAsUser<Plan>('POST', '/plans', { body });

export const fetchPlan = (id: string) => requestAsUser<Plan>('GET', path(id));

export const renamePlan = (id: string, name: string) => requestAsUser<Plan>('PATCH', path(id), { body: { name } satisfies RenamePlanBody });

export const duplicatePlan = (id: string, name: string) => requestAsUser<Plan>('POST', `${path(id)}/duplicate`, { body: { name } satisfies DuplicatePlanBody });

export const deletePlan = (id: string) => requestAsUser<void>('DELETE', path(id));

export interface SavedPlan extends Plan {
  check: PlanIssues;
}

export const savePlacements = (id: string, terms: PlanTerm[], expectedUpdatedAt: string) =>
  requestAsUser<SavedPlan>('PUT', `${path(id)}/placements`, { body: { terms, expectedUpdatedAt } satisfies SavePlanBoardBody });

export const fetchPlanIssues = (id: string) => requestAsUser<PlanIssues>('GET', `${path(id)}/issues`);

export interface PlanDropPreview {
  terms: PlanTerm[];
  placement: Placement;
  targets: Term[];
}
export interface PlanDropReport {
  term: Term;
  issues: PlanIssues;
}
export interface PlanDropReports {
  reports: PlanDropReport[];
}

export const previewPlanDrops = (id: string, body: PlanDropPreview, signal?: AbortSignal) =>
  requestAsUser<PlanDropReports>('POST', `${path(id)}/issues/drops`, { body, signal });

export const previewPlanIssues = (id: string, terms: PlanTerm[], signal?: AbortSignal) =>
  requestAsUser<PlanIssues>('POST', `${path(id)}/issues`, { body: { terms } satisfies PlanBoardBody, signal });

export const PLACEMENT_REASON_CODES = ['in_progress', 'compulsory', 'internship', 'chosen_elective', 'group_elective', 'avoided_but_needed', 'group_slot', 'prerequisite'] as const;
export const LEFT_OUT_REASON_CODES = ['internship_before_earliest_term', 'internship_term_not_allowed', 'internship_not_recorded', 'in_progress_in_earlier_term', 'not_in_curriculum', 'already_passed', 'already_in_progress', 'no_term_found'] as const;
export const GOAL_NOT_MET_CODES = ['credits_per_term_above_cap', 'credits_per_term_below_minimum', 'credits_per_term_underloads_term', 'target_not_reachable', 'graduation_not_reached'] as const;
export const GENERATOR_UNAVAILABLE_CODES = [...AUDIT_UNAVAILABLE_CODES, 'program_not_supported'] as const;
export const MAX_GENERATOR_COURSES = 300;

export type PlacementReasonCode = (typeof PLACEMENT_REASON_CODES)[number];
export type LeftOutReasonCode = (typeof LEFT_OUT_REASON_CODES)[number];
export type GoalNotMetCode = (typeof GOAL_NOT_MET_CODES)[number];
export type GeneratorUnavailableCode = (typeof GENERATOR_UNAVAILABLE_CODES)[number];

export interface GeneratePlanBody extends Pick<Onboarding, 'targetGraduationTerm' | 'creditsPerTerm'> {
  internshipTerm?: Onboarding['internshipTerm'];
  coursesToTake: string[];
  coursesToAvoid: string[];
}

export interface PlanReason<Code> {
  code: Code;
  courseCode: string | null;
  term: Term | null;
  requirementGroupId: string | null;
}

export interface GeneratedPlacement extends Placement {
  reason: PlanReason<PlacementReasonCode>;
}

export interface GeneratedTerm {
  term: Term;
  placements: GeneratedPlacement[];
}

export interface LeftOut {
  courseCode: string | null;
  requirementGroupId: string | null;
  reason: PlanReason<LeftOutReasonCode>;
}

export type BlockingRule = Pick<PlanIssue, 'code' | 'courseCode' | 'missingCourseCodes' | 'offeredTermNumbers' | 'limit' | 'requiredTerm' | 'afterCourseCode' | 'citation'>;

export interface GoalNotMet {
  code: GoalNotMetCode;
  term: Term | null;
  limit: number | null;
  citation: string | null;
  courseCodes: string[];
  suggestedCreditsPerTerm: number | null;
  blockingRules: BlockingRule[];
  internshipTerm: Term | null;
}

export type GeneratedPlanCheck = Omit<PlanIssues, 'planId'>;

export interface GeneratedPlan {
  programCode: string;
  cohortYear: number;
  terms: GeneratedTerm[];
  emptyTerms: Term[];
  check: GeneratedPlanCheck;
  leftOut: LeftOut[];
  estimatedGraduationTerm: Term | null;
  goalNotMet: GoalNotMet[];
}

export const generatePlan = (body: GeneratePlanBody, signal?: AbortSignal) =>
  requestAsUser<GeneratedPlan>('POST', '/plans/generate', { body, signal });
