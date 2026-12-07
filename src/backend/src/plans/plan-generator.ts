import { groupBy } from '../common/collections.js';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import { NO_INTERNSHIP } from '../onboarding/onboarding.dto.js';
import { courseRecords, type CourseRecord } from '../rules/attempts.js';
import { degreeAudit } from '../rules/audit.js';
import { creditCaps, termKind } from '../rules/credit-caps.js';
import { type CountedLink, placements } from '../rules/coverage.js';
import { checkPlan } from '../rules/plan-issues.js';
import { checkOfferingTerm, checkPrerequisites, passedOrAssumedBefore } from '../rules/prerequisites.js';
import { type BoardTerm, CITATIONS, type CreditSummary, type Placement, type PlanIssuesReport } from '../rules/types.js';
import { compareTerms, copyTerm, LAST_TERM_NUMBER, MAX_ACADEMIC_YEAR, nextTerm, type Term, termKey } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { MAX_BOARD_TERMS, MAX_TERM_PLACEMENTS } from './plan-board.js';
import type { GeneratedPlanDto, GeneratedPlanTermDto, GoalNotMetDto, LeftOutDto, LeftOutReasonCode, PlacementReasonCode } from './plan-generator.dto.js';
import { MAX_SLOT_CREDITS } from './plans.dto.js';

export interface PlanningGoal {
  targetGraduationTerm: Term | null;
  creditsPerTerm: number | null;
  internshipTerm?: Term | typeof NO_INTERNSHIP | null;
  coursesToTake: readonly string[];
  coursesToAvoid: readonly string[];
}

export interface PlannerInput {
  rules: CurriculumRules;
  transcript: readonly TranscriptEntry[];
  currentTerm: Term;
  goal: PlanningGoal;
}

interface ReasonParameters {
  courseCode: string | null;
  term: Term | null;
  requirementGroupId: string | null;
}

interface Reason<C extends string> extends ReasonParameters {
  code: C;
}

export interface PlannedItem {
  placement: Placement;
  credits: number;
  reason: Reason<PlacementReasonCode>;
}

interface Context {
  input: PlannerInput;
  counted: ReadonlyMap<string, CountedLink>;
  records: ReadonlyMap<string, CourseRecord>;
}

interface Shortfall {
  id: string;
  groupIds: string[];
  credits: number;
}

const AFTER_EVERY_RECORDED_TERM: Term = { year: MAX_ACADEMIC_YEAR, number: LAST_TERM_NUMBER };
const UNSAVED_PLAN_ID = '';
const COHORT_TOTAL = 'cohort_total';

const reasonOf = <C extends string>(code: C, parameters: Partial<ReasonParameters> = {}): Reason<C> => ({ code, courseCode: null, term: null, requirementGroupId: null, ...parameters });

const leftOutOf = (code: LeftOutReasonCode, subject: Partial<Pick<LeftOutDto, 'courseCode' | 'requirementGroupId'>> = {}, parameters: Partial<ReasonParameters> = {}): LeftOutDto => ({
  reason: reasonOf(code, parameters),
  courseCode: null,
  requirementGroupId: null,
  ...subject,
});

const contextOf = (input: PlannerInput): Context => ({ input, counted: placements(input.rules), records: courseRecords(input.transcript) });

function settled(ctx: Context, code: string): boolean {
  const record = ctx.records.get(code);
  return record !== undefined && (record.passed || record.inProgress);
}

const courseItem = (ctx: Context, code: string, reason: Reason<PlacementReasonCode>): PlannedItem => ({
  placement: { kind: 'course', courseCode: code, requirementGroupId: null, credits: null },
  credits: ctx.counted.get(code)!.course.credits,
  reason,
});

const slotItem = (groupId: string, credits: number): PlannedItem => ({
  placement: { kind: 'slot', courseCode: null, requirementGroupId: groupId, credits },
  credits,
  reason: reasonOf('group_slot', { requirementGroupId: groupId }),
});

export function selectCourses(input: PlannerInput): { items: PlannedItem[]; leftOut: LeftOutDto[] } {
  const ctx = contextOf(input);
  const chosen = new Map<string, PlannedItem>();
  for (const group of input.rules.groups.filter((g) => g.kind === 'compulsory')) {
    for (const { code } of group.courses) {
      if (ctx.counted.get(code)?.group.id === group.id && !settled(ctx, code)) chosen.set(code, courseItem(ctx, code, reasonOf('compulsory', { requirementGroupId: group.id })));
    }
  }
  const leftOut = chooseCoursesToTake(ctx, chosen);
  const slots = chooseElectives(ctx, chosen);
  return { items: withPrerequisites(ctx, [...chosen.values(), ...slots]), leftOut };
}

function chooseCoursesToTake(ctx: Context, chosen: Map<string, PlannedItem>): LeftOutDto[] {
  const leftOut: LeftOutDto[] = [];
  for (const code of ctx.input.goal.coursesToTake) {
    const link = ctx.counted.get(code);
    const record = ctx.records.get(code);
    if (chosen.has(code) || record?.inProgress) continue;
    if (!link) leftOut.push(leftOutOf('not_in_curriculum', { courseCode: code }));
    else if (record?.passed) leftOut.push(leftOutOf('already_passed', { courseCode: code }));
    else chosen.set(code, courseItem(ctx, code, reasonOf('chosen_elective', { requirementGroupId: link.group.id })));
  }
  return leftOut;
}

function chooseElectives(ctx: Context, chosen: Map<string, PlannedItem>): PlannedItem[] {
  const slots: PlannedItem[] = [];
  const skipped = new Set<string>();
  for (let gap = shortfall(ctx, chosen, skipped); gap; gap = shortfall(ctx, chosen, skipped)) {
    const pick = electiveFor(ctx, chosen, gap);
    if (pick) {
      chosen.set(pick.code, courseItem(ctx, pick.code, reasonOf('group_elective', { requirementGroupId: pick.groupId })));
      continue;
    }
    skipped.add(gap.id);
    const groupId = gap.groupIds.find((id) => ctx.input.rules.groups.some((g) => g.id === id && g.kind === 'elective'));
    if (groupId && gap.credits > 0) slots.push(slotItem(groupId, Math.min(gap.credits, MAX_SLOT_CREDITS)));
  }
  return slots;
}

const passOf = (courseCode: string, credits: number): TranscriptEntry => ({ courseCode, courseName: courseCode, credits, result: 'pass', grade: null, term: AFTER_EVERY_RECORDED_TERM });

const projectedTranscript = (ctx: Context, chosen: ReadonlyMap<string, PlannedItem>): TranscriptEntry[] => [
  ...ctx.input.transcript.map((e) => (e.result === 'in_progress' ? { ...e, result: 'pass' as const } : e)),
  ...[...chosen.values()].map((item) => passOf(item.placement.courseCode!, item.credits)),
];

function shortfall(ctx: Context, chosen: ReadonlyMap<string, PlannedItem>, skipped: ReadonlySet<string>): Shortfall | null {
  const { rules } = ctx.input;
  const audit = degreeAudit(rules, projectedTranscript(ctx, chosen));
  const inCurriculumOrder = (ids: readonly string[]) => rules.groups.map((g) => g.id).filter((id) => ids.includes(id));
  const electiveIds = rules.groups.filter((g) => g.kind === 'elective').map((g) => g.id);
  const gaps: Shortfall[] = [
    ...audit.groups.filter((g) => g.kind === 'elective' && !g.met).map((g) => ({ id: g.id, groupIds: [g.id], credits: g.remainingCredits ?? 0 })),
    ...audit.combinedMinimums.filter((m) => !m.met).map((m) => ({ id: m.id, groupIds: inCurriculumOrder(m.groupIds), credits: m.remainingCredits })),
    ...totalShortfall(audit.credits, electiveIds),
  ];
  return gaps.find((gap) => !skipped.has(gap.id)) ?? null;
}

function totalShortfall({ towardTotal, totalRequired }: CreditSummary, electiveIds: string[]): Shortfall[] {
  return totalRequired !== null && towardTotal < totalRequired ? [{ id: COHORT_TOTAL, groupIds: electiveIds, credits: totalRequired - towardTotal }] : [];
}

function electiveFor(ctx: Context, chosen: ReadonlyMap<string, PlannedItem>, gap: Shortfall): { code: string; groupId: string } | null {
  const { rules, goal } = ctx.input;
  const open = gap.groupIds.flatMap((groupId) =>
    (rules.groups.find((g) => g.id === groupId)?.courses ?? [])
      .filter((c) => c.countsTowardTotal && ctx.counted.get(c.code)?.group.id === groupId && !chosen.has(c.code) && !settled(ctx, c.code))
      .map((c) => ({ code: c.code, groupId })),
  );
  const avoided = (code: string) => Number(goal.coursesToAvoid.includes(code));
  const waiting = (code: string) => Number(!(rules.prerequisites.get(code) ?? []).every((p) => settled(ctx, p) || chosen.has(p)));
  return [...open].sort((a, b) => avoided(a.code) - avoided(b.code) || waiting(a.code) - waiting(b.code))[0] ?? null;
}

function withPrerequisites(ctx: Context, items: readonly PlannedItem[]): PlannedItem[] {
  const byCode = new Map(items.flatMap((i) => (i.placement.courseCode === null ? [] : [[i.placement.courseCode, i] as const])));
  const emitted = new Set<PlannedItem>();
  const ordered: PlannedItem[] = [];
  const emit = (item: PlannedItem): void => {
    if (emitted.has(item)) return;
    emitted.add(item);
    const dependent = item.placement.courseCode;
    for (const code of dependent === null ? [] : (ctx.input.rules.prerequisites.get(dependent) ?? [])) {
      if (settled(ctx, code) || !ctx.counted.has(code)) continue;
      const prerequisite = byCode.get(code) ?? courseItem(ctx, code, reasonOf('prerequisite', { courseCode: dependent }));
      byCode.set(code, prerequisite);
      emit(prerequisite);
    }
    ordered.push(item);
  };
  items.forEach(emit);
  return ordered;
}

const toPlacement = (item: PlannedItem) => ({ ...item.placement, reason: item.reason });

function inProgressTerms(ctx: Context): GeneratedPlanTermDto[] {
  const rows = ctx.input.transcript.filter((e) => e.result === 'in_progress' && ctx.records.get(e.courseCode)?.inProgress && ctx.counted.has(e.courseCode));
  const latestRowPerCourse = [...groupBy(rows, (e) => e.courseCode).values()].map((courseRows) => courseRows.sort((a, b) => compareTerms(a.term, b.term)).at(-1)!);
  const byTerm = [...groupBy(latestRowPerCourse, (e) => termKey(e.term)).values()].sort((a, b) => compareTerms(a[0]!.term, b[0]!.term));
  return byTerm.map((termRows) => ({
    term: copyTerm(termRows[0]!.term),
    placements: termRows.map((e) => toPlacement(courseItem(ctx, e.courseCode, reasonOf('in_progress', { requirementGroupId: ctx.counted.get(e.courseCode)!.group.id })))),
  }));
}

interface LoadLimit {
  goal: number;
  cap: number;
}

function loadLimit({ rules, goal }: PlannerInput, term: Term): LoadLimit | null {
  const kind = termKind(rules.trainingType, term.number);
  if (rules.trainingType === null || kind !== 'main') return null;
  const { max } = creditCaps(rules.trainingType, kind);
  return { goal: Math.min(goal.creditsPerTerm ?? max, max), cap: max };
}

function allowedIn(ctx: Context, item: PlannedItem, term: Term, passed: ReadonlySet<string>): boolean {
  const code = item.placement.courseCode;
  if (code === null) return true;
  const { prerequisites, offeringTerms } = ctx.input.rules;
  return checkPrerequisites(prerequisites.get(code) ?? null, passed).status !== 'not_met' && checkOfferingTerm(offeringTerms.get(code) ?? null, term).status !== 'not_offered';
}

function fillTerm(ctx: Context, term: Term, remaining: readonly PlannedItem[], limit: LoadLimit, plannedEarlier: ReadonlyMap<string, Term>): PlannedItem[] {
  const passed = passedOrAssumedBefore(ctx.records, plannedEarlier, term);
  const here: PlannedItem[] = [];
  let load = 0;
  for (const item of remaining) {
    if (here.length === MAX_TERM_PLACEMENTS) break;
    const fits = load + item.credits <= limit.goal || (here.length === 0 && item.credits <= limit.cap);
    if (fits && allowedIn(ctx, item, term, passed)) {
      here.push(item);
      load += item.credits;
    }
  }
  return here;
}

export function placeCourses(input: PlannerInput, items: readonly PlannedItem[]): { terms: GeneratedPlanTermDto[]; unplaced: PlannedItem[] } {
  const ctx = contextOf(input);
  const terms = inProgressTerms(ctx);
  const plannedEarlier = new Map<string, Term>();
  const lastHeld = terms.at(-1)?.term;
  let term = nextTerm(lastHeld && compareTerms(lastHeld, input.currentTerm) > 0 ? lastHeld : input.currentTerm);
  let remaining = [...items];
  for (let tried = 0; remaining.length && terms.length < MAX_BOARD_TERMS && tried < MAX_BOARD_TERMS; tried++, term = nextTerm(term)) {
    const limit = loadLimit(input, term);
    const here = limit === null ? [] : fillTerm(ctx, term, remaining, limit, plannedEarlier);
    if (!here.length) continue;
    terms.push({ term: copyTerm(term), placements: here.map(toPlacement) });
    for (const item of here) if (item.placement.courseCode !== null) plannedEarlier.set(item.placement.courseCode, copyTerm(term));
    remaining = remaining.filter((item) => !here.includes(item));
  }
  return { terms, unplaced: remaining };
}

const courseCodesIn = (terms: readonly GeneratedPlanTermDto[]): string[] => terms.flatMap((t) => t.placements.flatMap((p) => p.courseCode ?? []));

function estimatedGraduationTerm(input: PlannerInput, terms: readonly GeneratedPlanTermDto[], check: PlanIssuesReport): Term | null {
  if (check.issues.some((issue) => issue.code === 'requirement_not_covered')) return null;
  const recorded = [...input.transcript].sort((a, b) => compareTerms(a.term, b.term)).at(-1)?.term;
  const last = terms.at(-1)?.term ?? recorded;
  return last ? copyTerm(last) : null;
}

function creditsAboveCap({ rules, goal }: PlannerInput, terms: readonly GeneratedPlanTermDto[]): GoalNotMetDto[] {
  const wanted = goal.creditsPerTerm;
  if (wanted === null || rules.trainingType === null) return [];
  const trainingType = rules.trainingType;
  for (const { term } of terms) {
    const kind = termKind(trainingType, term.number);
    const max = kind === null ? null : creditCaps(trainingType, kind).max;
    if (max !== null && wanted > max) return [{ code: 'credits_per_term_above_cap', term: copyTerm(term), limit: max, citation: CITATIONS.creditCaps, courseCodes: [] }];
  }
  return [];
}

function targetNotReachable({ goal }: PlannerInput, terms: readonly GeneratedPlanTermDto[], estimated: Term | null): GoalNotMetDto[] {
  const target = goal.targetGraduationTerm;
  if (target === null || (estimated !== null && compareTerms(estimated, target) <= 0)) return [];
  const after = terms.filter((t) => compareTerms(t.term, target) > 0);
  return [{ code: 'target_not_reachable', term: copyTerm(target), limit: null, citation: null, courseCodes: courseCodesIn(after) }];
}

function internshipLeftOut({ goal }: PlannerInput): LeftOutDto[] {
  const term = goal.internshipTerm;
  return term && term !== NO_INTERNSHIP ? [leftOutOf('internship_rule_not_decided', {}, { term: copyTerm(term) })] : [];
}

const asBoard = (terms: readonly GeneratedPlanTermDto[]): BoardTerm[] =>
  terms.map(({ term, placements: tiles }) => ({ term, placements: tiles.map(({ kind, courseCode, requirementGroupId, credits }) => ({ kind, courseCode, requirementGroupId, credits })) }));

export function generatePlan(input: PlannerInput): GeneratedPlanDto {
  const { rules, transcript, currentTerm } = input;
  const selection = selectCourses(input);
  const { terms, unplaced } = placeCourses(input, selection.items);
  const report = checkPlan({ planId: UNSAVED_PLAN_ID, rules, transcript, terms: asBoard(terms), catalogCredits: new Map(), currentTerm });
  const estimated = estimatedGraduationTerm(input, terms, report);
  return {
    programCode: rules.programCode,
    cohortYear: rules.cohortYear,
    terms,
    check: { trainingType: report.trainingType, terms: report.terms, issues: report.issues, coverage: report.coverage },
    leftOut: [
      ...internshipLeftOut(input),
      ...selection.leftOut,
      ...unplaced.map((item) => leftOutOf('no_term_found', { courseCode: item.placement.courseCode, requirementGroupId: item.placement.requirementGroupId })),
    ],
    estimatedGraduationTerm: estimated,
    goalNotMet: [...creditsAboveCap(input, terms), ...targetNotReachable(input, terms, estimated)],
  };
}
