import type { CurriculumRuleGroup, CurriculumRules } from '../curriculum/curriculum-rules.js';
import { groupBy } from '../common/collections.js';
import { compareTerms, copyTerm, type Term, termKey, termLabel } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { courseRecords, type CourseRecord, recordBefore } from './attempts.js';
import { requirementCoverage } from './audit.js';
import { type CapViolation, checkTermLoad, everyRowExempt, type LoadCourse, minimumCitation, type TermLoadCheck } from './credit-caps.js';
import { type CountedLink, placements } from './coverage.js';
import { checkOfferingTerm, checkPrerequisites, passedOrAssumedBefore } from './prerequisites.js';
import {
  checkDirectlyAfter,
  checkEarliestTerm,
  checkRegistrationCredits,
  creditMinimumOf,
  creditsFinishedBy,
  earliestTermOf,
  registrationCredits,
  registrationTermOf,
  takenTermsOf,
} from './registration.js';
import {
  type BoardTerm,
  CITATIONS,
  type CombinedMinimumCoverage,
  type CreditSummary,
  type GroupCoverage,
  type Placement,
  type PlanCoverage,
  PLAN_ISSUE_KINDS,
  type PlanGroupCoverage,
  type PlanIssue,
  type PlanIssueKind,
  type PlanIssuesReport,
  type PlanTermLoad,
  type RequirementCoverage,
} from './types.js';

export interface PlanCheckInput {
  planId: string;
  rules: CurriculumRules;
  transcript: readonly TranscriptEntry[];
  terms: readonly BoardTerm[];
  catalogCredits: ReadonlyMap<string, number>;
  currentTerm: Term;
}

export interface PlacementFacts {
  rules: CurriculumRules;
  passed: ReadonlySet<string>;
  takenTerms: (courseCode: string) => readonly Term[];
  registrationCreditsFor: (placementTerm: Term) => number;
}

interface PlanContext extends Omit<PlacementFacts, 'passed'> {
  currentTerm: Term;
  placed: ReadonlyMap<string, CountedLink>;
  records: ReadonlyMap<string, CourseRecord>;
  exemptSittings: ReadonlySet<string>;
  inProgressNow: readonly TranscriptEntry[];
  catalogCredits: ReadonlyMap<string, number>;
}

interface CourseTile {
  term: Term;
  position: number;
  courseCode: string;
}

const existing = (issues: readonly (PlanIssue | null)[]): PlanIssue[] => issues.filter((i): i is PlanIssue => i !== null);

const issue = (fields: Pick<PlanIssue, 'code' | 'kind' | 'citation' | 'message'> & Partial<PlanIssue>): PlanIssue => ({
  term: null,
  position: null,
  courseCode: null,
  requirementGroupId: null,
  combinedMinimumId: null,
  missingCourseCodes: [],
  offeredTermNumbers: [],
  credits: null,
  limit: null,
  requiredTerm: null,
  afterCourseCode: null,
  ...fields,
});

export const courseCodesOf = (terms: readonly BoardTerm[]): string[] =>
  terms.flatMap((t) => t.placements.flatMap((p) => (p.kind === 'course' && p.courseCode !== null ? [p.courseCode] : [])));

const slotCountsTowardTotal = (rules: CurriculumRules, groupId: string | null): boolean =>
  rules.groups.find((g) => g.id === groupId)?.courses.every((c) => c.countsTowardTotal) ?? true;

const placedCredits = (plan: Pick<PlanContext, 'placed' | 'catalogCredits'>, code: string): number | undefined =>
  plan.placed.get(code)?.course.credits ?? plan.catalogCredits.get(code);

const attemptedFrom = (records: ReadonlyMap<string, CourseRecord>, tile: Pick<CourseTile, 'term' | 'courseCode'>): boolean =>
  (records.get(tile.courseCode)?.attempts ?? []).some((a) => compareTerms(a.term, tile.term) >= 0);

const isUnrecordedPast = (plan: Pick<PlanContext, 'records' | 'currentTerm'>, tile: Pick<CourseTile, 'term' | 'courseCode'>): boolean =>
  compareTerms(tile.term, plan.currentTerm) < 0 && !attemptedFrom(plan.records, tile);

export function checkPlan(input: PlanCheckInput): PlanIssuesReport {
  const terms = [...input.terms].sort((a, b) => compareTerms(a.term, b.term));
  const records = courseRecords(input.transcript);
  const recorded = { records, currentTerm: input.currentTerm };
  const counted = countedPlacements(recorded, terms);
  const placed = placements(input.rules);
  const plan: PlanContext = {
    rules: input.rules,
    currentTerm: input.currentTerm,
    placed,
    records,
    exemptSittings: exemptSittings(input.transcript),
    inProgressNow: inProgressIn(input.transcript, input.currentTerm),
    catalogCredits: input.catalogCredits,
    takenTerms: (code) => [...(counted.get(code) ?? []), ...takenTermsOf(records.get(code))],
    registrationCreditsFor: memoizedByTerm((placementTerm) => projectedRegistrationCredits(input, placed, terms, placementTerm)),
  };
  const issues: PlanIssue[] = [];
  const loads: PlanTermLoad[] = [];
  const firstPlacedIn = new Map<string, Term>();
  const plannedEarlier = new Map<string, Term>();

  for (const board of terms) {
    const checked = checkTerm(plan, board, firstPlacedIn, plannedEarlier);
    loads.push(checked.load);
    issues.push(...checked.issues);
    for (const [code, term] of firstOf(countedPlacements(recorded, [board]))) if (!plannedEarlier.has(code)) plannedEarlier.set(code, term);
  }

  const coverage = projectedCoverage(input, plan.placed, terms);
  issues.push(...coverage.issues);
  return { planId: input.planId, trainingType: input.rules.trainingType, terms: loads, issues, coverage: coverage.coverage };
}

export type PlanIssueCounts = Record<PlanIssueKind, number>;

export function placedIssueCounts(issues: readonly Pick<PlanIssue, 'kind' | 'term'>[]): PlanIssueCounts {
  const counts = Object.fromEntries(PLAN_ISSUE_KINDS.map((kind) => [kind, 0])) as PlanIssueCounts;
  for (const { kind, term } of issues) if (term !== null) counts[kind] += 1;
  return counts;
}

export const requirementsShort = (issues: readonly Pick<PlanIssue, 'code'>[]): number => issues.filter(({ code }) => code === 'requirement_not_covered').length;

function memoizedByTerm<T>(compute: (term: Term) => T): (term: Term) => T {
  const known = new Map<string, T>();
  return (term) => {
    const key = termKey(term);
    if (!known.has(key)) known.set(key, compute(term));
    return known.get(key)!;
  };
}

function countedPlacements(recorded: Pick<PlanContext, 'records' | 'currentTerm'>, terms: readonly BoardTerm[]): Map<string, Term[]> {
  const counted = new Map<string, Term[]>();
  for (const { term, placements: tiles } of terms) {
    for (const p of tiles) {
      if (p.kind === 'course' && p.courseCode !== null && !isUnrecordedPast(recorded, { term, courseCode: p.courseCode })) counted.set(p.courseCode, [...(counted.get(p.courseCode) ?? []), copyTerm(term)]);
    }
  }
  return counted;
}

const firstOf = (counted: ReadonlyMap<string, readonly Term[]>): Map<string, Term> => new Map([...counted].map(([code, list]) => [code, list[0]!]));

function checkTerm(plan: PlanContext, { term, placements: tiles }: BoardTerm, firstPlacedIn: Map<string, Term>, plannedEarlier: ReadonlyMap<string, Term>) {
  const at = copyTerm(term);
  const passed = passedOrAssumedBefore(plan.records, plannedEarlier, term);
  const placementIssues: PlanIssue[] = [];
  const load: LoadCourse[] = [];
  const unknownCredits: string[] = [];

  tiles.forEach((placement, position) => {
    if (placement.kind === 'slot' || placement.courseCode === null) {
      load.push(slotLoad(plan.rules, placement));
      return;
    }
    const tile: CourseTile = { term: at, position, courseCode: placement.courseCode };
    const credits = placedCredits(plan, tile.courseCode);
    const counted = countsInPlanLoad(plan, tile);
    if (counted && credits === undefined) unknownCredits.push(tile.courseCode);
    if (counted && credits !== undefined) load.push({ credits, excludedFromMinimum: plan.placed.get(tile.courseCode)?.course.countsTowardTotal === false });
    const first = firstPlacedIn.get(tile.courseCode);
    if (!first) firstPlacedIn.set(tile.courseCode, at);
    placementIssues.push(...courseIssues(plan, tile, { credits, first, passed }));
  });

  if (compareTerms(term, plan.currentTerm) === 0) load.push(...inProgressLoad(plan, new Set(courseCodesOf([{ term, placements: tiles }]))));
  const checked = checkTermLoad(plan.rules, term, load);
  return {
    load: { term: at, kind: checked.kind, credits: checked.credits, caps: checked.caps },
    issues: [...loadIssues(plan.rules, at, checked, unknownCredits), ...placementIssues],
  };
}

function inProgressIn(transcript: readonly TranscriptEntry[], term: Term): TranscriptEntry[] {
  const rows = transcript.filter((e) => e.result === 'in_progress' && compareTerms(e.term, term) === 0);
  return [...groupBy(rows, (e) => e.courseCode).values()].map((courseRows) => courseRows[0]!);
}

const inProgressLoad = (plan: Pick<PlanContext, 'inProgressNow' | 'placed'>, placedInTerm: ReadonlySet<string>): LoadCourse[] =>
  plan.inProgressNow
    .filter((e) => !placedInTerm.has(e.courseCode))
    .map((e) => ({ credits: e.credits, excludedFromMinimum: plan.placed.get(e.courseCode)?.course.countsTowardTotal === false }));

const countsInPlanLoad = (plan: Pick<PlanContext, 'exemptSittings'>, tile: CourseTile): boolean => !plan.exemptSittings.has(sitting(tile.courseCode, tile.term));

function exemptSittings(transcript: readonly TranscriptEntry[]): Set<string> {
  const rowsBySitting = groupBy(transcript, (e) => sitting(e.courseCode, e.term));
  return new Set([...rowsBySitting].filter(([, rows]) => everyRowExempt(rows)).map(([key]) => key));
}

const slotLoad = (rules: CurriculumRules, slot: Placement): LoadCourse => ({
  credits: slot.credits ?? 0,
  excludedFromMinimum: !slotCountsTowardTotal(rules, slot.requirementGroupId),
});

interface CourseFacts {
  credits: number | undefined;
  first: Term | undefined;
  passed: ReadonlySet<string>;
}

function courseIssues(plan: PlanContext, tile: CourseTile, facts: CourseFacts): PlanIssue[] {
  const record = plan.records.get(tile.courseCode);
  return [
    ...existing([
      facts.credits === undefined ? creditsNotRecorded(tile) : null,
      facts.first ? placedTwice(tile, facts.first) : null,
      plan.placed.has(tile.courseCode) ? null : notInCurriculum(plan.rules, tile),
      repeatIssue(record ? recordBefore(record, tile.term) : null, tile),
      isUnrecordedPast(plan, tile) ? pastTermNoAttempt(tile) : null,
    ]),
    ...placementIssues({ ...plan, passed: facts.passed }, tile),
  ];
}

const placementIssues = (facts: PlacementFacts, tile: CourseTile): PlanIssue[] =>
  existing([
    prerequisiteIssue(facts.rules, tile, facts.passed),
    offeringIssue(facts.rules, tile),
    earliestTermIssue(facts.rules, tile),
    directlyAfterIssue(facts, tile),
    registrationCreditsIssue(facts, tile),
  ]);

export const canPlace = (facts: PlacementFacts, courseCode: string, term: Term): boolean =>
  placementIssues(facts, { courseCode, term, position: 0 }).every(({ kind }) => kind !== 'violation');

const creditsNotRecorded = (tile: CourseTile): PlanIssue =>
  issue({
    ...tile,
    code: 'credits_not_recorded',
    kind: 'unknown',
    citation: CITATIONS.termLoad,
    message: `${tile.courseCode} is not in the catalog, so its credits are unknown and left out of the load of ${termLabel(tile.term)}.`,
  });

const placedTwice = (tile: CourseTile, first: Term): PlanIssue =>
  issue({ ...tile, code: 'placed_twice', kind: 'violation', citation: CITATIONS.planModel, message: `${tile.courseCode} is already placed in ${termLabel(first)}; a plan places a course once.` });

const notInCurriculum = (rules: CurriculumRules, tile: CourseTile): PlanIssue =>
  issue({
    ...tile,
    code: 'not_in_curriculum',
    kind: 'flag',
    citation: CITATIONS.curriculum,
    message: `No requirement group of ${rules.curriculumCode} lists ${tile.courseCode}, so it counts toward nothing.`,
  });

function repeatIssue(standing: CourseRecord | null, tile: CourseTile): PlanIssue | null {
  if (standing?.passed) {
    return issue({
      ...tile,
      code: 'already_passed',
      kind: 'flag',
      citation: CITATIONS.gradeImprovement,
      message: `${tile.courseCode} is already passed. Taking it again is a grade improvement, and the last grade becomes official even if it is lower.`,
    });
  }
  if (standing?.inProgress) {
    return issue({
      ...tile,
      code: 'already_in_progress',
      kind: 'flag',
      citation: CITATIONS.gradeImprovement,
      message: `${tile.courseCode} is in progress before ${termLabel(tile.term)}, and the plan assumes it passes. Taking it again is a grade improvement, or a retake if it fails.`,
    });
  }
  return null;
}

const pastTermNoAttempt = (tile: CourseTile): PlanIssue =>
  issue({
    ...tile,
    code: 'past_term_no_attempt',
    kind: 'flag',
    citation: CITATIONS.passingGrade,
    message: `${tile.courseCode} is placed in ${termLabel(tile.term)}, which is over, but the transcript has no attempt of it in that term or later, so this placement does not count as passed.`,
  });

function prerequisiteIssue(rules: CurriculumRules, tile: CourseTile, passed: ReadonlySet<string>): PlanIssue | null {
  const check = checkPrerequisites(rules.prerequisites.get(tile.courseCode) ?? null, passed);
  if (check.status === 'not_recorded') {
    return issue({
      ...tile,
      code: 'prerequisites_not_recorded',
      kind: 'unknown',
      citation: CITATIONS.prerequisite,
      message: `The prerequisites of ${tile.courseCode} are not recorded for ${rules.curriculumCode}: unknown, not checked.`,
    });
  }
  if (check.status === 'not_met') {
    return issue({
      ...tile,
      code: 'prerequisite_not_met',
      kind: 'violation',
      missingCourseCodes: check.missing,
      citation: CITATIONS.prerequisite,
      message: `${tile.courseCode} needs ${check.missing.join(', ')} passed before ${termLabel(tile.term)}.`,
    });
  }
  return null;
}

function offeringIssue(rules: CurriculumRules, tile: CourseTile): PlanIssue | null {
  const check = checkOfferingTerm(rules.offeringTerms.get(tile.courseCode) ?? null, tile.term);
  if (check.status === 'not_recorded') {
    return issue({
      ...tile,
      code: 'offering_terms_not_recorded',
      kind: 'unknown',
      citation: CITATIONS.offering,
      message: `The offering terms of ${tile.courseCode} are not recorded for ${rules.curriculumCode}: unknown, not checked.`,
    });
  }
  if (check.status === 'not_offered') {
    return issue({
      ...tile,
      code: 'not_offered',
      kind: 'violation',
      offeredTermNumbers: check.offeredTermNumbers,
      citation: CITATIONS.offering,
      message: `${tile.courseCode} is taught in term ${check.offeredTermNumbers.join(', ')}, not term ${tile.term.number}.`,
    });
  }
  return null;
}

function earliestTermIssue(rules: CurriculumRules, tile: CourseTile): PlanIssue | null {
  const check = checkEarliestTerm(earliestTermOf(rules, tile.courseCode), tile.term);
  if (check.status === 'allowed') return null;
  return issue({
    ...tile,
    code: 'before_earliest_term',
    kind: 'violation',
    requiredTerm: check.earliest,
    citation: CITATIONS.curriculumTerms,
    message: `${tile.courseCode} is taken no earlier than ${termLabel(check.earliest)} for the ${rules.cohortYear} cohort, not in ${termLabel(tile.term)}.`,
  });
}

function directlyAfterIssue(facts: PlacementFacts, tile: CourseTile): PlanIssue | null {
  const check = checkDirectlyAfter(facts.rules, tile.courseCode, tile.term, facts.takenTerms);
  if (check.status === 'allowed') return null;
  return issue({
    ...tile,
    code: 'not_directly_after',
    kind: 'violation',
    requiredTerm: check.requiredTerm,
    afterCourseCode: check.after,
    citation: CITATIONS.curriculumTerms,
    message: `${tile.courseCode} is registered in the term right after ${check.after}, ${termLabel(check.requiredTerm)}, not in ${termLabel(tile.term)}.`,
  });
}

function registrationCreditsIssue(facts: PlacementFacts, tile: CourseTile): PlanIssue | null {
  const minimum = creditMinimumOf(facts.rules, tile.courseCode);
  if (minimum === null) return null;
  const registrationTerm = registrationTermOf(tile.term);
  const check = checkRegistrationCredits(minimum, registrationTerm, facts.registrationCreditsFor(tile.term));
  if (check.status !== 'not_met') return null;
  return issue({
    ...tile,
    code: 'registration_credits_below_minimum',
    kind: 'violation',
    credits: check.credits,
    limit: check.limit,
    citation: CITATIONS.graduationProjectCredits,
    message: `${tile.courseCode} in ${termLabel(tile.term)} is registered in ${termLabel(registrationTerm)}, which needs ${check.limit} accumulated credits finished by ${termLabel(creditsFinishedBy(registrationTerm))}; the plan has ${check.credits}.`,
  });
}

function loadIssues(rules: CurriculumRules, term: Term, checked: TermLoadCheck, unknownCredits: readonly string[]): PlanIssue[] {
  const violations = unknownCredits.length ? checked.violations.filter((v) => v.rule === 'above_maximum') : checked.violations;
  return existing([
    checked.caps === null ? capsNotChecked(rules, term, checked) : null,
    unknownCredits.length ? loadNotChecked(rules, term, checked, unknownCredits, violations.length > 0) : null,
    ...violations.map((v) => capViolationIssue(term, v)),
  ]);
}

const capsNotChecked = (rules: CurriculumRules, term: Term, checked: TermLoadCheck): PlanIssue =>
  issue({
    term,
    code: 'caps_not_checked',
    kind: 'unknown',
    credits: checked.credits,
    citation: CITATIONS.creditCaps,
    message: `The training type of ${rules.programCode} is not recorded, so the load of ${termLabel(term)} is not checked.`,
  });

function loadNotChecked(rules: CurriculumRules, term: Term, checked: TermLoadCheck, unknownCredits: readonly string[], aboveMaximum: boolean): PlanIssue | null {
  if (checked.caps === null) return null;
  const { min, max } = checked.caps;
  const minOpen = checked.violations.some((v) => v.rule === 'below_minimum');
  const maxOpen = !aboveMaximum;
  if (!minOpen && !maxOpen) return null;
  const against = minOpen && maxOpen ? `the caps of ${min}–${max}` : minOpen ? `the minimum of ${min}` : `the maximum of ${max}`;
  const citations = new Set([...(minOpen ? [minimumCitation(rules, term)] : []), ...(maxOpen ? [CITATIONS.creditCaps] : [])]);
  return issue({
    term,
    code: 'load_not_checked',
    kind: 'unknown',
    credits: checked.credits,
    citation: [...citations].join('; '),
    message: `The credits of ${unknownCredits.join(', ')} are unknown, so ${termLabel(term)} holds at least ${checked.credits} credits and is not checked against ${against}.`,
  });
}

function capViolationIssue(term: Term, violation: CapViolation): PlanIssue {
  const below = violation.rule === 'below_minimum';
  return issue({
    term,
    code: below ? 'load_below_minimum' : 'load_above_maximum',
    kind: 'flag',
    credits: violation.credits,
    limit: violation.limit,
    citation: violation.citation,
    message: `${termLabel(term)} holds ${violation.credits} credits, ${below ? 'below the minimum' : 'above the maximum'} of ${violation.limit}. ${violation.petition}`,
  });
}

const sitting = (courseCode: string, term: Term): string => `${courseCode}@${termKey(term)}`;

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

const notCovered = (fields: Partial<PlanIssue> & Pick<PlanIssue, 'message'>): PlanIssue =>
  issue({ code: 'requirement_not_covered', kind: 'violation', citation: CITATIONS.graduation, ...fields });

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
  return notCovered({
    requirementGroupId: group.id,
    missingCourseCodes: missing,
    ...(missingOptions ? { missingOptions } : {}),
    credits,
    limit: group.requiredCredits,
    message,
  });
}

const minimumNotCovered = (minimum: CombinedMinimumCoverage): PlanIssue =>
  notCovered({
    combinedMinimumId: minimum.id,
    credits: minimum.credits,
    limit: minimum.creditsMin,
    message: `With the plan completed, "${minimum.name}" has ${minimum.credits} of at least ${minimum.creditsMin} credits.`,
  });

function totalNotCovered({ towardTotal, totalRequired }: CreditSummary): PlanIssue[] {
  if (totalRequired === null || towardTotal >= totalRequired) return [];
  return [
    notCovered({
      credits: towardTotal,
      limit: totalRequired,
      message: `With the plan completed, ${towardTotal} of the ${totalRequired} credits of the cohort total are covered.`,
    }),
  ];
}

function projectedCoverage(input: PlanCheckInput, placed: ReadonlyMap<string, CountedLink>, terms: readonly BoardTerm[]): { coverage: PlanCoverage; issues: PlanIssue[] } {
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
