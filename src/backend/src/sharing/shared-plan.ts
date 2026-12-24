import type { CourseSummary, CurriculumLabels } from '../curriculum/curriculum.service.js';
import type { PlanDto } from '../plans/plans.dto.js';
import { type Placement, PLAN_ISSUE_CODES, type PlanIssue, type PlanIssueCode, type PlanIssuesReport } from '../rules/types.js';
import { copyTerm, termKey } from '../terms/term.js';
import type { SharedPlacementDto, SharedPlanCoverageDto, SharedPlanDto, SharedPlanIssueDto } from './sharing.dto.js';

export const SHARED_ISSUE_CODES = [
  'prerequisites_not_recorded',
  'not_offered',
  'offering_terms_not_recorded',
  'load_below_minimum',
  'load_above_maximum',
  'caps_not_checked',
  'load_not_checked',
  'placed_twice',
  'not_in_curriculum',
  'credits_not_recorded',
  'before_earliest_term',
] as const satisfies readonly PlanIssueCode[];

export const TRANSCRIPT_ISSUE_CODES = [
  'prerequisite_not_met',
  'already_passed',
  'already_in_progress',
  'requirement_not_covered',
  'past_term_no_attempt',
  'not_directly_after',
  'registration_credits_below_minimum',
] as const satisfies readonly PlanIssueCode[];

const notAmong = (shown: readonly PlanIssueCode[]): PlanIssueCode[] => PLAN_ISSUE_CODES.filter((code) => !shown.includes(code));

export const WITHHELD_ISSUE_CODES: PlanIssueCode[] = notAmong(SHARED_ISSUE_CODES);

const WITH_TRANSCRIPT_CHECKS: readonly PlanIssueCode[] = [...SHARED_ISSUE_CODES, ...TRANSCRIPT_ISSUE_CODES];

interface SharedPlanSource {
  plan: PlanDto;
  report: PlanIssuesReport;
  courses: ReadonlyMap<string, CourseSummary>;
  curriculum: CurriculumLabels;
  ownerName: string | null;
  showTranscriptChecks?: boolean;
}

const sharedIssue = (i: PlanIssue): SharedPlanIssueDto => ({
  code: i.code,
  kind: i.kind,
  term: i.term ? copyTerm(i.term) : null,
  position: i.position,
  courseCode: i.courseCode,
  offeredTermNumbers: [...i.offeredTermNumbers],
  credits: i.credits,
  limit: i.limit,
  requiredTerm: i.requiredTerm ? copyTerm(i.requiredTerm) : null,
  afterCourseCode: i.afterCourseCode,
  citation: i.citation,
  message: i.message,
});

function nameOf<T>(names: ReadonlyMap<string, T>, id: string | null, what: string): T | null {
  if (id === null) return null;
  const name = names.get(id);
  if (name === undefined) throw new Error(`The rule engine reported an issue of a ${what} that its coverage does not list`);
  return name;
}

function sharedCoverage({ coverage }: PlanIssuesReport): SharedPlanCoverageDto {
  return {
    groups: coverage.groups.map((g) => ({
      name: g.name, nameEn: g.nameEn, kind: g.kind, requiredCredits: g.requiredCredits, credits: g.credits, remainingCredits: g.remainingCredits, met: g.met,
      ...(g.missingOptions ? { missingOptions: g.missingOptions } : {}),
    })),
    combinedMinimums: coverage.combinedMinimums.map((m) => ({ name: m.name, creditsMin: m.creditsMin, credits: m.credits, remainingCredits: m.remainingCredits, met: m.met })),
    totalRequired: coverage.totalRequired,
    totalCredits: coverage.totalCredits,
    totalRemaining: coverage.totalRemaining,
    graduation: coverage.graduation,
  };
}

function withTranscriptChecks(report: PlanIssuesReport): Pick<SharedPlanDto, 'issues' | 'issueCodesNotShown' | 'coverage'> {
  const groups = new Map(report.coverage.groups.map((g) => [g.id, g]));
  const minimumNames = new Map(report.coverage.combinedMinimums.map((m) => [m.id, m.name]));
  return {
    issues: report.issues
      .filter((i) => WITH_TRANSCRIPT_CHECKS.includes(i.code))
      .map((i) => {
        const group = nameOf(groups, i.requirementGroupId, 'requirement group');
        return {
          ...sharedIssue(i),
          missingCourseCodes: [...i.missingCourseCodes],
          ...(i.missingOptions ? { missingOptions: i.missingOptions } : {}),
          requirementGroupName: group?.name ?? null,
          requirementGroupNameEn: group?.nameEn ?? null,
          combinedMinimumName: nameOf(minimumNames, i.combinedMinimumId, 'combined minimum'),
        };
      }),
    issueCodesNotShown: notAmong(WITH_TRANSCRIPT_CHECKS),
    coverage: sharedCoverage(report),
  };
}

function sharedPlacement(placement: Placement, courses: ReadonlyMap<string, CourseSummary>, curriculum: CurriculumLabels): SharedPlacementDto {
  if (placement.kind === 'course' && placement.courseCode !== null) {
    const course = courses.get(placement.courseCode);
    return {
      kind: 'course',
      courseCode: placement.courseCode,
      nameVi: course?.nameVi ?? null,
      nameEn: course?.nameEn ?? null,
      credits: course?.credits ?? null,
      requirementGroupName: null,
      requirementGroupNameEn: null,
    };
  }
  const group = placement.requirementGroupId === null ? undefined : curriculum.groupNames.get(placement.requirementGroupId);
  return { kind: 'slot', courseCode: null, nameVi: null, nameEn: null, credits: placement.credits, requirementGroupName: group?.name ?? null, requirementGroupNameEn: group?.nameEn ?? null };
}

export function sharedPlan({ plan, report, courses, curriculum, ownerName, showTranscriptChecks = false }: SharedPlanSource): SharedPlanDto {
  const loads = new Map(report.terms.map((load) => [termKey(load.term), load]));
  return {
    name: plan.name,
    ownerName,
    curriculum: {
      code: curriculum.code,
      cohortYear: curriculum.cohortYear,
      nameVi: curriculum.nameVi,
      nameEn: curriculum.nameEn,
      program: { code: curriculum.program.code, nameVi: curriculum.program.nameVi, nameEn: curriculum.program.nameEn },
    },
    updatedAt: plan.updatedAt,
    terms: plan.terms.map(({ term, placements }) => {
      const load = loads.get(termKey(term));
      if (!load) throw new Error(`The rule engine reported no load for term ${termKey(term)}`);
      return {
        term: copyTerm(term),
        kind: load.kind,
        credits: load.credits,
        caps: load.caps ? { min: load.caps.min, max: load.caps.max } : null,
        placements: placements.map((p) => sharedPlacement(p, courses, curriculum)),
      };
    }),
    ...(showTranscriptChecks
      ? withTranscriptChecks(report)
      : { issues: report.issues.filter((i) => (SHARED_ISSUE_CODES as readonly PlanIssueCode[]).includes(i.code)).map(sharedIssue), issueCodesNotShown: [...WITHHELD_ISSUE_CODES] }),
  };
}
