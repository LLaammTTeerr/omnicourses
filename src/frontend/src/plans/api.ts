import type {
  CreatePlanDto,
  DuplicatePlanDto,
  GeneratePlanDto,
  GeneratedPlacementDto,
  GeneratedPlanDto,
  GeneratedPlanIssuesDto,
  GeneratedPlanTermDto,
  GoalNotMetDto,
  LeftOutDto,
  PlanBoardDto,
  PlanCombinedMinimumCoverageDto,
  PlanCoverageDto,
  PlanCurriculumDto,
  PlanDropPreviewDto,
  PlanDropReportDto,
  PlanDropReportsDto,
  PlanGeneratorUnavailableDto,
  PlanDto,
  PlanGroupCoverageDto,
  PlanIssueDto,
  PlanIssuesDto,
  PlanListDto,
  PlanListItemDto,
  PlanPlacementDto,
  PlanPreviewDto,
  PlanTermDto,
  PlanTermLoadDto,
  RenamePlanDto,
  SavePlanBoardDto,
  SavedPlanDto,
} from '../api-contract.generated.js';
import { segment } from '../api.js';
import { requestAsUser } from '../auth/store.js';
import { AUDIT_UNAVAILABLE_CODES, type CreditCaps } from '../audit/api.js';

export const PLACEMENT_KINDS = ['course', 'slot'] as const satisfies readonly PlacementKind[];
export type PlacementKind = Placement['kind'];

export type Placement = PlanPlacementDto;
export type PlanTerm = PlanTermDto;
export type PlanCurriculum = PlanCurriculumDto;

export type PlanSummary = Omit<PlanDto, 'terms'>;
export type Plan = PlanDto;
export type PlanPreview = PlanPreviewDto;
export type PlanListItem = PlanListItemDto;
export type PlanList = PlanListDto;
export type CreatePlanBody = CreatePlanDto;
export type RenamePlanBody = RenamePlanDto;
export type DuplicatePlanBody = DuplicatePlanDto;
export type PlanBoardBody = PlanBoardDto;
export type SavePlanBoardBody = SavePlanBoardDto;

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
] as const satisfies readonly PlanIssueCode[];
export type PlanIssueCode = PlanIssue['code'];

export const PLAN_ISSUE_KINDS = ['violation', 'flag', 'unknown'] as const satisfies readonly PlanIssueKind[];
export type PlanIssueKind = PlanIssue['kind'];

export type PlanIssue = PlanIssueDto;

export type { CreditCaps };

export const TERM_KINDS = ['main', 'summer'] as const satisfies readonly TermKind[];
export type TermKind = NonNullable<PlanTermLoad['kind']>;

export type PlanTermLoad = PlanTermLoadDto;
export type PlanGroupCoverage = PlanGroupCoverageDto;
export type PlanCombinedMinimumCoverage = PlanCombinedMinimumCoverageDto;
export type PlanCoverage = PlanCoverageDto;
export type PlanIssues = PlanIssuesDto;

const path = (id: string) => `/plans/${segment(id)}`;

export const fetchPlans = () => requestAsUser<PlanList>('GET', '/plans');

export const createPlan = (body: CreatePlanBody) => requestAsUser<Plan>('POST', '/plans', { body });

export const fetchPlan = (id: string) => requestAsUser<Plan>('GET', path(id));

export const renamePlan = (id: string, name: string) => requestAsUser<Plan>('PATCH', path(id), { body: { name } satisfies RenamePlanBody });

export const duplicatePlan = (id: string, name: string) => requestAsUser<Plan>('POST', `${path(id)}/duplicate`, { body: { name } satisfies DuplicatePlanBody });

export const deletePlan = (id: string) => requestAsUser<void>('DELETE', path(id));

export type SavedPlan = SavedPlanDto;

export const savePlacements = (id: string, terms: PlanTerm[], expectedUpdatedAt: string) =>
  requestAsUser<SavedPlan>('PUT', `${path(id)}/placements`, { body: { terms, expectedUpdatedAt } satisfies SavePlanBoardBody });

export const fetchPlanIssues = (id: string) => requestAsUser<PlanIssues>('GET', `${path(id)}/issues`);

export type PlanDropPreview = PlanDropPreviewDto;
export type PlanDropReport = PlanDropReportDto;
export type PlanDropReports = PlanDropReportsDto;

export const previewPlanDrops = (id: string, body: PlanDropPreview, signal?: AbortSignal) =>
  requestAsUser<PlanDropReports>('POST', `${path(id)}/issues/drops`, { body, signal });

export const previewPlanIssues = (id: string, terms: PlanTerm[], signal?: AbortSignal) =>
  requestAsUser<PlanIssues>('POST', `${path(id)}/issues`, { body: { terms } satisfies PlanBoardBody, signal });

export const PLACEMENT_REASON_CODES = ['in_progress', 'compulsory', 'internship', 'chosen_elective', 'group_elective', 'avoided_but_needed', 'group_slot', 'prerequisite'] as const satisfies readonly PlacementReasonCode[];
export const LEFT_OUT_REASON_CODES = ['internship_before_earliest_term', 'internship_term_not_allowed', 'internship_not_recorded', 'in_progress_in_earlier_term', 'not_in_curriculum', 'already_passed', 'already_in_progress', 'no_term_found'] as const satisfies readonly LeftOutReasonCode[];
export const GOAL_NOT_MET_CODES = ['credits_per_term_above_cap', 'credits_per_term_below_minimum', 'credits_per_term_underloads_term', 'target_not_reachable', 'graduation_not_reached'] as const satisfies readonly GoalNotMetCode[];
export const GENERATOR_UNAVAILABLE_CODES = [...AUDIT_UNAVAILABLE_CODES, 'program_not_supported'] as const satisfies readonly GeneratorUnavailableCode[];
export const MAX_GENERATOR_COURSES = 300;

export type PlacementReasonCode = GeneratedPlacement['reason']['code'];
export type LeftOutReasonCode = LeftOut['reason']['code'];
export type GoalNotMetCode = GoalNotMet['code'];
export type GeneratorUnavailableCode = PlanGeneratorUnavailableDto['code'];
export type GeneratePlanBody = GeneratePlanDto;

export type GeneratedPlacement = GeneratedPlacementDto;
export type GeneratedTerm = GeneratedPlanTermDto;
export type LeftOut = LeftOutDto;
export type GoalNotMet = GoalNotMetDto;
export type GeneratedPlanCheck = GeneratedPlanIssuesDto;
export type GeneratedPlan = GeneratedPlanDto;

export const generatePlan = (body: GeneratePlanBody, signal?: AbortSignal) =>
  requestAsUser<GeneratedPlan>('POST', '/plans/generate', { body, signal });
