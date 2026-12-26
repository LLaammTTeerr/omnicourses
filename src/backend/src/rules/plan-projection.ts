import { groupBy } from '../common/collections.js';
import type { CurriculumRuleGroup, CurriculumRules } from '../curriculum/curriculum-rules.js';
import { compareTerms, type Term, termKey } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { courseRecords, type CourseRecord } from './attempts.js';
import { requirementCoverage } from './audit.js';
import type { CountedLink } from './coverage.js';
import { sitting } from './credit-caps.js';
import { issue } from './issue.js';
import type { CourseTile, PlanCheckInput, PlanContext } from './plan-issues.js';
import { creditsFinishedBy, registrationCredits, registrationTermOf } from './registration.js';
import type { BoardTerm, CombinedMinimumCoverage, CreditSummary, GroupCoverage, PlanCoverage, PlanGroupCoverage, PlanIssue, RequirementCoverage } from './types.js';

export const slotCountsTowardTotal = (rules: CurriculumRules, groupId: string | null): boolean =>
  rules.groups.find((g) => g.id === groupId)?.courses.every((c) => c.countsTowardTotal) ?? true;

export const placedCredits = (plan: Pick<PlanContext, 'placed' | 'catalogCredits'>, code: string): number | undefined =>
  plan.placed.get(code)?.course.credits ?? plan.catalogCredits.get(code);

const attemptedFrom = (records: ReadonlyMap<string, CourseRecord>, tile: Pick<CourseTile, 'term' | 'courseCode'>): boolean =>
  (records.get(tile.courseCode)?.attempts ?? []).some((a) => compareTerms(a.term, tile.term) >= 0);

export const isUnrecordedPast = (plan: Pick<PlanContext, 'records' | 'currentTerm'>, tile: Pick<CourseTile, 'term' | 'courseCode'>): boolean =>
  compareTerms(tile.term, plan.currentTerm) < 0 && !attemptedFrom(plan.records, tile);

interface ProjectedTranscript {
  entries: TranscriptEntry[];
  slotsByGroup: Map<string, CurriculumRuleGroup['courses']>;
}

const passOf = (courseCode: string, credits: number, term: Term): TranscriptEntry => ({ courseCode, courseName: courseCode, credits, result: 'pass', grade: null, term });

export function projectedTranscript(input: PlanCheckInput, placed: ReadonlyMap<string, CountedLink>, terms: readonly BoardTerm[]): ProjectedTranscript {
  const { rules } = input;
  const entries: TranscriptEntry[] = input.transcript.map((e) => (e.result === 'in_progress' ? { ...e, result: 'pass' as const } : e));
  const sat = new Set(input.transcript.map((e) => sitting(e.courseCode, e.term)));
  const recorded = { records: courseRecords(input.transcript), currentTerm: input.currentTerm };
  const slots: { groupId: string; slot: CurriculumRuleGroup['courses'][number] }[] = [];

  for (const { term, placements: tiles } of terms) {
    tiles.forEach((tile, position) => {
      if (tile.kind === 'course' && tile.courseCode !== null) {
        if (sat.has(sitting(tile.courseCode, term)) || isUnrecordedPast(recorded, { term, courseCode: tile.courseCode })) return;
        const credits = placedCredits({ placed, catalogCredits: input.catalogCredits }, tile.courseCode);
        if (credits !== undefined) entries.push(passOf(tile.courseCode, credits, term));
      } else if (tile.requirementGroupId !== null && tile.credits !== null) {
        const code = `slot:${termKey(term)}-${position}`;
        slots.push({ groupId: tile.requirementGroupId, slot: { code, nameVi: code, nameEn: null, credits: tile.credits, countsTowardTotal: slotCountsTowardTotal(rules, tile.requirementGroupId), countsTowardGpa: false } });
        entries.push(passOf(code, tile.credits, term));
      }
    });
  }
  const slotsByGroup = new Map([...groupBy(slots, (s) => s.groupId)].map(([id, list]) => [id, list.map((s) => s.slot)]));
  return { entries, slotsByGroup };
}

export function projectedRequirementCoverage(input: PlanCheckInput, placed: ReadonlyMap<string, CountedLink>, terms: readonly BoardTerm[], asOf: Term | null = null): RequirementCoverage {
  const { rules } = input;
  const { entries, slotsByGroup } = projectedTranscript(input, placed, terms);
  const withSlots: CurriculumRules = { ...rules, groups: rules.groups.map((g) => ({ ...g, courses: [...g.courses, ...(slotsByGroup.get(g.id) ?? [])] })) };
  return requirementCoverage(withSlots, entries, asOf);
}

export const projectedRegistrationCredits = (input: PlanCheckInput, placed: ReadonlyMap<string, CountedLink>, terms: readonly BoardTerm[], placementTerm: Term): number =>
  registrationCredits(projectedRequirementCoverage(input, placed, terms, creditsFinishedBy(registrationTermOf(placementTerm))).credits);

const projectedCredits = (g: GroupCoverage): number => g.passedCredits + g.overflowInCredits;

const unfinishedCourses = (group: GroupCoverage) => group.courses.filter((c) => c.status !== 'passed' && c.status !== 'counted_in_other_group');

function projectedGroup(group: GroupCoverage): PlanGroupCoverage {
  const { id, name, nameEn, kind, requiredCredits, remainingCredits, met } = group;
  const coverage: PlanGroupCoverage = { id, name, nameEn, kind, requiredCredits, credits: projectedCredits(group), remainingCredits, met };
  if (met || !group.options.length || group.options.some((o) => o.passed)) return coverage;

  const incomplete = new Map(unfinishedCourses(group).map((c) => [c.code, c.credits]));
  const missingOptions = group.options.map((o) => o.courseCodes.filter((code) => incomplete.has(code)));
  const optionCredits = missingOptions.map((codes) => codes.reduce((sum, code) => sum + incomplete.get(code)!, 0));
  return { ...coverage, missingOptions, remainingCredits: Math.max(remainingCredits ?? 0, Math.min(...optionCredits)) };
}

function groupNotCovered(group: GroupCoverage, { credits, missingOptions }: PlanGroupCoverage): PlanIssue {
  const missing = group.kind === 'compulsory' ? unfinishedCourses(group).map((c) => c.code) : [];
  const prefix = `With the plan completed, "${group.nameEn ?? group.name}"`;
  const message = missingOptions
    ? `${prefix} still needs one option: ${missingOptions.map((codes) => codes.join(' + ')).join(' or ')}.`
    : missing.length
      ? `${prefix} still needs ${missing.join(', ')}.`
      : `${prefix} has ${credits} of ${group.requiredCredits} credits.`;
  return issue('requirement_not_covered', {
    requirementGroupId: group.id,
    missingCourseCodes: missing,
    ...(missingOptions ? { missingOptions } : {}),
    credits,
    limit: group.requiredCredits,
    message,
  });
}

const minimumNotCovered = (minimum: CombinedMinimumCoverage): PlanIssue =>
  issue('requirement_not_covered', {
    combinedMinimumId: minimum.id,
    credits: minimum.credits,
    limit: minimum.creditsMin,
    message: `With the plan completed, "${minimum.name}" has ${minimum.credits} of at least ${minimum.creditsMin} credits.`,
  });

function totalNotCovered({ towardTotal, totalRequired }: CreditSummary): PlanIssue[] {
  if (totalRequired === null || towardTotal >= totalRequired) return [];
  return [
    issue('requirement_not_covered', {
      credits: towardTotal,
      limit: totalRequired,
      message: `With the plan completed, ${towardTotal} of the ${totalRequired} credits of the cohort total are covered.`,
    }),
  ];
}

export function projectedCoverage(input: PlanCheckInput, placed: ReadonlyMap<string, CountedLink>, terms: readonly BoardTerm[]): { coverage: PlanCoverage; issues: PlanIssue[] } {
  const projected = projectedRequirementCoverage(input, placed, terms);
  const issues: PlanIssue[] = [];
  const groups = projected.groups.map((group) => {
    const coverage = projectedGroup(group);
    if (!group.met) issues.push(groupNotCovered(group, coverage));
    return coverage;
  });
  issues.push(...projected.combinedMinimums.filter((m) => !m.met).map(minimumNotCovered), ...totalNotCovered(projected.credits));
  const combinedMinimums = projected.combinedMinimums.map((m) => ({ id: m.id, name: m.name, creditsMin: m.creditsMin, credits: m.credits, remainingCredits: m.remainingCredits, met: m.met }));
  const { towardTotal, totalRequired, remaining } = projected.credits;
  return {
    coverage: { groups, combinedMinimums, totalRequired, totalCredits: towardTotal, totalRemaining: remaining, graduation: projected.graduation.status },
    issues,
  };
}
