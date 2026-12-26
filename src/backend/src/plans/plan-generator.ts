import { groupBy } from '../common/collections.js';
import type { CurriculumRules } from '../curriculum/curriculum-rules.js';
import { NO_INTERNSHIP } from '../onboarding/onboarding.dto.js';
import { courseRecords, type CourseRecord } from '../rules/attempts.js';
import { creditCaps, mainTermMaximum, minimumCitation, termKind } from '../rules/credit-caps.js';
import { type CountedLink, placements } from '../rules/coverage.js';
import { canPlace, checkPlan, type PlacementFacts, type PlanCheckInput, projectedRegistrationCredits, projectedRequirementCoverage } from '../rules/plan-issues.js';
import { checkOfferingTerm, passedOrAssumedBefore } from '../rules/prerequisites.js';
import { checkDirectlyAfter, checkEarliestTerm, earliestTermOf, internshipCourseOf, takenTermsOf } from '../rules/registration.js';
import { type BoardTerm, CITATIONS, type Placement, type PlanIssue, type PlanIssuesReport, type RequirementCoverage } from '../rules/types.js';
import { compareTerms, copyTerm, nextTerm, type Term, termKey } from '../terms/term.js';
import type { TranscriptEntry } from '../transcript/transcript-entry.js';
import { MAX_BOARD_TERMS, MAX_TERM_PLACEMENTS } from './plan-board.js';
import { type GeneratedPlanDto, type GeneratedPlanTermDto, type GoalNotMetDto, type LeftOutDto, type LeftOutReasonCode, MAX_BLOCKING_RULES, type PlacementReasonCode } from './plan-generator.dto.js';
import type { BlockingRuleDto } from './plan-issues.dto.js';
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
  excluded: ReadonlySet<string>;
}

interface Shortfall {
  id: string;
  groupIds: string[];
  credits: number;
}

export interface PlacedCourses {
  held: GeneratedPlanTermDto[];
  planned: GeneratedPlanTermDto[];
  unplaced: PlannedItem[];
  window: Term[];
}

const UNSAVED_PLAN_ID = '';
const NO_CATALOG_CREDITS: ReadonlyMap<string, number> = new Map();
const COHORT_TOTAL = 'cohort_total';
const SWAPPABLE_REASONS: readonly PlacementReasonCode[] = ['group_elective', 'avoided_but_needed'];

const reasonOf = <C extends string>(code: C, parameters: Partial<ReasonParameters> = {}): Reason<C> => ({ code, courseCode: null, term: null, requirementGroupId: null, ...parameters });

const leftOutOf = (code: LeftOutReasonCode, subject: Partial<Pick<LeftOutDto, 'courseCode' | 'requirementGroupId'>> = {}, parameters: Partial<ReasonParameters> = {}): LeftOutDto => ({
  reason: reasonOf(code, parameters),
  courseCode: null,
  requirementGroupId: null,
  ...subject,
});

const contextOf = (input: PlannerInput, excluded: ReadonlySet<string> = new Set()): Context => ({ input, counted: placements(input.rules), records: courseRecords(input.transcript), excluded });

const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function settled(ctx: Context, code: string): boolean {
  const record = ctx.records.get(code);
  return record !== undefined && (record.passed || record.inProgress);
}

const countedGroupId = (ctx: Context, code: string): string => ctx.counted.get(code)!.group.id;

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

export function selectCourses(input: PlannerInput, excluded: ReadonlySet<string> = new Set()): { items: PlannedItem[]; leftOut: LeftOutDto[] } {
  const ctx = contextOf(input, new Set([...excluded, ...internshipDecidedApart(input)]));
  const chosen = new Map<string, PlannedItem>();
  for (const group of input.rules.groups.filter((g) => g.kind === 'compulsory')) {
    for (const { code } of group.courses) {
      if (ctx.counted.get(code)?.group.id === group.id && !settled(ctx, code)) chosen.set(code, courseItem(ctx, code, reasonOf('compulsory', { requirementGroupId: group.id })));
    }
  }
  const leftOut = [...chooseInternship(ctx, chosen), ...chooseCoursesToTake(ctx, chosen)];
  const slots = chooseElectives(ctx, chosen);
  return { items: withPrerequisites(ctx, [...chosen.values(), ...slots]), leftOut };
}

const internshipTermOf = ({ goal }: PlannerInput): Term | null => (goal.internshipTerm && goal.internshipTerm !== NO_INTERNSHIP ? goal.internshipTerm : null);

function internshipDecidedApart(input: PlannerInput): string[] {
  const code = internshipCourseOf(input.rules);
  return input.goal.internshipTerm && code !== null ? [code] : [];
}

function chooseInternship(ctx: Context, chosen: Map<string, PlannedItem>): LeftOutDto[] {
  const term = internshipTermOf(ctx.input);
  if (term === null) return [];
  const code = internshipCourseOf(ctx.input.rules);
  if (code === null || !ctx.counted.has(code)) return [leftOutOf('internship_not_recorded', {}, { term: copyTerm(term) })];
  const record = ctx.records.get(code);
  if (record?.inProgress) return [leftOutOf('already_in_progress', { courseCode: code })];
  if (record?.passed) return [leftOutOf('already_passed', { courseCode: code })];
  const refusal = internshipRefusal(ctx, code, term);
  if (refusal !== null) return [refusal];
  chosen.set(code, courseItem(ctx, code, reasonOf('internship', { courseCode: code, term: copyTerm(term), requirementGroupId: countedGroupId(ctx, code) })));
  return [];
}

function internshipRefusal(ctx: Context, code: string, term: Term): LeftOutDto | null {
  const earliest = checkEarliestTerm(earliestTermOf(ctx.input.rules, code), term);
  if (earliest.status === 'too_early') return leftOutOf('internship_before_earliest_term', { courseCode: code }, { term: earliest.earliest });
  const plannable = compareTerms(term, ctx.input.currentTerm) > 0 && loadLimit(ctx.input, term) !== null && offeredIn(ctx, code, term);
  return plannable ? null : leftOutOf('internship_term_not_allowed', { courseCode: code }, { term: copyTerm(term) });
}

function chooseCoursesToTake(ctx: Context, chosen: Map<string, PlannedItem>): LeftOutDto[] {
  const leftOut: LeftOutDto[] = [];
  for (const code of ctx.input.goal.coursesToTake) {
    const link = ctx.counted.get(code);
    const record = ctx.records.get(code);
    if (chosen.has(code) || (internshipTermOf(ctx.input) !== null && code === internshipCourseOf(ctx.input.rules))) continue;
    if (!link) leftOut.push(leftOutOf('not_in_curriculum', { courseCode: code }));
    else if (record?.inProgress) leftOut.push(leftOutOf('already_in_progress', { courseCode: code }));
    else if (record?.passed) leftOut.push(leftOutOf('already_passed', { courseCode: code }));
    else chosen.set(code, courseItem(ctx, code, reasonOf('chosen_elective', { requirementGroupId: link.group.id })));
  }
  return leftOut;
}

function chooseElectives(ctx: Context, chosen: Map<string, PlannedItem>): PlannedItem[] {
  const slots: PlannedItem[] = [];
  const skipped = new Set<string>();
  const items = () => [...chosen.values(), ...slots];
  for (let gap = shortfall(ctx, items(), skipped); gap; gap = shortfall(ctx, items(), skipped)) {
    const current = items();
    const pick = candidatesFor(ctx, current, gap).find((candidate) => remainingIn(projected(ctx, [...current, ...candidate]), gap.id) < gap.credits);
    if (!pick) skipped.add(gap.id);
    for (const item of pick ?? []) {
      if (item.placement.courseCode === null) slots.push(item);
      else chosen.set(item.placement.courseCode, item);
    }
  }
  return slots;
}

function projected(ctx: Context, items: readonly PlannedItem[]): RequirementCoverage {
  const board: BoardTerm[] = [{ term: nextTerm(ctx.input.currentTerm), placements: items.map((i) => i.placement) }];
  return projectedRequirementCoverage(checkInputOf(ctx.input, []), ctx.counted, board);
}

function remainingIn(audit: RequirementCoverage, gapId: string): number {
  if (gapId === COHORT_TOTAL) return Math.max(0, (audit.credits.totalRequired ?? 0) - audit.credits.towardTotal);
  const group = audit.groups.find((g) => g.id === gapId);
  if (group) return group.met ? 0 : (group.remainingCredits ?? 0);
  const minimum = audit.combinedMinimums.find((m) => m.id === gapId);
  return minimum && !minimum.met ? minimum.remainingCredits : 0;
}

function shortfall(ctx: Context, items: readonly PlannedItem[], skipped: ReadonlySet<string>): Shortfall | null {
  const { rules } = ctx.input;
  const audit = projected(ctx, items);
  const inCurriculumOrder = (ids: readonly string[]) => rules.groups.map((g) => g.id).filter((id) => ids.includes(id));
  const gaps = [
    ...audit.groups.filter((g) => g.kind === 'elective' && !g.met).map((g) => ({ id: g.id, groupIds: [g.id] })),
    ...audit.combinedMinimums.filter((m) => !m.met).map((m) => ({ id: m.id, groupIds: inCurriculumOrder(m.groupIds) })),
    ...(remainingIn(audit, COHORT_TOTAL) > 0 ? [{ id: COHORT_TOTAL, groupIds: rules.groups.filter((g) => g.kind === 'elective').map((g) => g.id) }] : []),
  ];
  const gap = gaps.find((g) => !skipped.has(g.id));
  return gap ? { ...gap, credits: remainingIn(audit, gap.id) } : null;
}

function candidatesFor(ctx: Context, items: readonly PlannedItem[], gap: Shortfall): PlannedItem[][] {
  const { rules, goal } = ctx.input;
  const taken = new Set(items.flatMap((i) => i.placement.courseCode ?? []));
  const open = (code: string) => !taken.has(code) && !settled(ctx, code) && !ctx.excluded.has(code);
  const bundles = rules.groups.flatMap((g) => {
    const inOption = new Set(g.options.flat());
    const singles = g.courses.filter((c) => !inOption.has(c.code) && c.countsTowardTotal && ctx.counted.get(c.code)?.group.id === g.id && open(c.code)).map((c) => [c.code]);
    const options = g.options.map((option) => option.filter((code) => !settled(ctx, code) && !taken.has(code))).filter((rest) => rest.length > 0 && rest.every(open));
    return [...singles, ...options];
  });
  const avoided = (code: string) => Number(goal.coursesToAvoid.includes(code));
  const missing = (code: string, bundle: readonly string[]) => (rules.prerequisites.get(code) ?? []).filter((p) => !settled(ctx, p) && !taken.has(p) && !bundle.includes(p));
  const pullsAvoided = (bundle: readonly string[]) => Math.max(...bundle.flatMap((code) => [avoided(code), ...missing(code, bundle).map(avoided)]));
  const outsideGap = (bundle: readonly string[]) => Number(!bundle.some((code) => gap.groupIds.includes(countedGroupId(ctx, code))));
  const waiting = (bundle: readonly string[]) => Number(bundle.some((code) => missing(code, bundle).length > 0));
  const finishing = startedOptionCourses(projected(ctx, items), gap);
  const outsideStartedOption = (bundle: readonly string[]) => Number(!bundle.every((code) => finishing.has(code)));
  const ranked = [...bundles].sort(
    (a, b) => outsideStartedOption(a) - outsideStartedOption(b) || pullsAvoided(a) - pullsAvoided(b) || outsideGap(a) - outsideGap(b) || waiting(a) - waiting(b),
  );
  const courses = ranked.map((bundle) =>
    bundle.map((code) => courseItem(ctx, code, reasonOf(avoided(code) ? 'avoided_but_needed' : 'group_elective', { requirementGroupId: countedGroupId(ctx, code) }))),
  );
  return [...courses, ...slotFor(ctx, gap).map((slot) => [slot])];
}

function startedOptionCourses(audit: RequirementCoverage, gap: Shortfall): Set<string> {
  const options = audit.groups.filter((g) => gap.groupIds.includes(g.id)).flatMap((g) => g.options);
  return new Set(options.filter((o) => o.started && !o.passed).flatMap((o) => o.courseCodes));
}

function slotFor(ctx: Context, gap: Shortfall): PlannedItem[] {
  const groupId = gap.groupIds.find((id) => ctx.input.rules.groups.some((g) => g.id === id && g.kind === 'elective' && g.options.length === 0));
  return groupId && gap.credits > 0 ? [slotItem(groupId, Math.min(gap.credits, largestSlot(ctx.input.rules)))] : [];
}

const largestSlot = ({ trainingType }: CurriculumRules): number => (trainingType === null ? MAX_SLOT_CREDITS : Math.min(MAX_SLOT_CREDITS, mainTermMaximum(trainingType)));

function withPrerequisites(ctx: Context, items: readonly PlannedItem[]): PlannedItem[] {
  const byCourse = new Map(items.flatMap((i) => (i.placement.courseCode === null ? [] : [[i.placement.courseCode, i] as const])));
  const emitted = new Set<PlannedItem>();
  const ordered: PlannedItem[] = [];
  const emit = (item: PlannedItem): void => {
    if (emitted.has(item)) return;
    emitted.add(item);
    const dependent = item.placement.courseCode;
    for (const code of dependent === null ? [] : (ctx.input.rules.prerequisites.get(dependent) ?? [])) {
      if (settled(ctx, code) || !ctx.counted.has(code)) continue;
      const prerequisite = byCourse.get(code) ?? courseItem(ctx, code, reasonOf('prerequisite', { courseCode: dependent }));
      byCourse.set(code, prerequisite);
      emit(prerequisite);
    }
    ordered.push(item);
  };
  items.forEach(emit);
  return ordered;
}

const toPlacement = (item: PlannedItem) => ({ ...item.placement, reason: item.reason });

function latestInProgressRows(ctx: Context): TranscriptEntry[] {
  const rows = ctx.input.transcript.filter((e) => e.result === 'in_progress' && ctx.records.get(e.courseCode)?.inProgress && ctx.counted.has(e.courseCode));
  const latest = [...groupBy(rows, (e) => e.courseCode).values()].map((courseRows) => [...courseRows].sort((a, b) => compareTerms(a.term, b.term)).at(-1)!);
  return latest.sort((a, b) => compareTerms(a.term, b.term) || byCode(a.courseCode, b.courseCode));
}

const beforeCurrentTerm = (ctx: Context, entry: TranscriptEntry): boolean => compareTerms(entry.term, ctx.input.currentTerm) < 0;

function inProgressTerms(ctx: Context): GeneratedPlanTermDto[] {
  const rows = latestInProgressRows(ctx).filter((e) => !beforeCurrentTerm(ctx, e));
  return [...groupBy(rows, (e) => termKey(e.term)).values()].map((termRows) => ({
    term: copyTerm(termRows[0]!.term),
    placements: termRows.map((e) => toPlacement(courseItem(ctx, e.courseCode, reasonOf('in_progress', { requirementGroupId: countedGroupId(ctx, e.courseCode) })))),
  }));
}

function inProgressInEarlierTerms(input: PlannerInput): LeftOutDto[] {
  const ctx = contextOf(input);
  return latestInProgressRows(ctx)
    .filter((e) => beforeCurrentTerm(ctx, e))
    .map((e) => leftOutOf('in_progress_in_earlier_term', { courseCode: e.courseCode }, { term: copyTerm(e.term) }));
}

interface LoadLimit {
  goal: number;
  minimum: number;
  cap: number;
  placements: number;
}

const NO_LIMIT = Infinity;
const UNLIMITED: LoadLimit = { goal: NO_LIMIT, minimum: 0, cap: NO_LIMIT, placements: NO_LIMIT };

function loadLimit({ rules, goal }: PlannerInput, term: Term): LoadLimit | null {
  const kind = termKind(rules.trainingType, term.number);
  if (rules.trainingType === null || kind !== 'main') return null;
  if (goal.creditsPerTerm === NO_LIMIT) return UNLIMITED;
  const { min, max } = creditCaps({ ...rules, trainingType: rules.trainingType }, term);
  return { goal: Math.min(goal.creditsPerTerm ?? max, max), minimum: min ?? 0, cap: max, placements: MAX_TERM_PLACEMENTS };
}

const offeredIn = (ctx: Context, code: string, term: Term): boolean => checkOfferingTerm(ctx.input.rules.offeringTerms.get(code) ?? null, term).status !== 'not_offered';

interface TermState {
  term: Term;
  placement: PlacementFacts;
  unplaced: readonly PlannedItem[];
}

const directlyAfter = (ctx: Context, code: string): string | null => ctx.input.rules.registrationRules.get(code)?.directlyAfter ?? null;

const pinnedTermOf = (item: PlannedItem): Term | null => (item.reason.code === 'internship' ? item.reason.term : null);

function allowedIn(ctx: Context, item: PlannedItem, state: TermState): boolean {
  const code = item.placement.courseCode;
  const pinned = pinnedTermOf(item);
  if (pinned !== null && compareTerms(pinned, state.term) !== 0) return false;
  if (code === null) return true;
  const after = directlyAfter(ctx, code);
  const waitsForAnother = after !== null && state.unplaced.some((i) => i.placement.courseCode === after);
  return !waitsForAnother && canPlace(state.placement, code, state.term);
}

function boundToTerm(ctx: Context, item: PlannedItem, state: TermState): boolean {
  const pinned = pinnedTermOf(item);
  if (pinned !== null) return compareTerms(pinned, state.term) === 0;
  const code = item.placement.courseCode;
  const after = code === null ? null : directlyAfter(ctx, code);
  return code !== null && after !== null && state.placement.takenTerms(after).length > 0 && checkDirectlyAfter(ctx.input.rules, code, state.term, state.placement.takenTerms).status === 'allowed';
}

interface Filled {
  plannedEarlier: ReadonlyMap<string, Term>;
  boardSoFar: readonly GeneratedPlanTermDto[];
}

function fillTerm(ctx: Context, term: Term, remaining: readonly PlannedItem[], limit: LoadLimit, { plannedEarlier, boardSoFar }: Filled): PlannedItem[] {
  let credits: number | null = null;
  const creditsSoFar = (): number => {
    const board = asBoard(boardSoFar);
    return projectedRegistrationCredits(checkInputOf(ctx.input, board), ctx.counted, board, term);
  };
  const state: TermState = {
    term,
    placement: {
      rules: ctx.input.rules,
      passed: passedOrAssumedBefore(ctx.records, plannedEarlier, term),
      takenTerms: (code) => [...(plannedEarlier.has(code) ? [plannedEarlier.get(code)!] : []), ...takenTermsOf(ctx.records.get(code))],
      registrationCreditsFor: () => (credits ??= creditsSoFar()),
    },
    unplaced: remaining,
  };
  const bound = remaining.filter((item) => boundToTerm(ctx, item, state));
  const here: PlannedItem[] = [];
  let load = 0;
  for (const item of [...bound, ...remaining.filter((i) => !bound.includes(i))]) {
    if (here.length === limit.placements) break;
    const fits = load + item.credits <= limit.goal || (here.length === 0 && item.credits <= limit.cap);
    if (fits && allowedIn(ctx, item, state)) {
      here.push(item);
      load += item.credits;
    }
  }
  return here;
}

export function placeCourses(input: PlannerInput, items: readonly PlannedItem[]): PlacedCourses {
  const ctx = contextOf(input);
  const held = inProgressTerms(ctx);
  const planned: GeneratedPlanTermDto[] = [];
  const window: Term[] = [];
  const plannedEarlier = new Map<string, Term>();
  const lastHeld = held.at(-1)?.term;
  let term = nextTerm(lastHeld && compareTerms(lastHeld, input.currentTerm) > 0 ? lastHeld : input.currentTerm);
  let remaining = [...items];
  for (let tried = 0; remaining.length && held.length + planned.length < MAX_BOARD_TERMS && tried < MAX_BOARD_TERMS; tried++, term = nextTerm(term)) {
    const limit = loadLimit(input, term);
    if (limit === null) continue;
    window.push(copyTerm(term));
    const here = fillTerm(ctx, term, remaining, limit, { plannedEarlier, boardSoFar: [...held, ...planned] });
    if (!here.length) continue;
    planned.push({ term: copyTerm(term), placements: here.map(toPlacement) });
    for (const item of here) if (item.placement.courseCode !== null) plannedEarlier.set(item.placement.courseCode, copyTerm(term));
    remaining = remaining.filter((item) => !here.includes(item));
  }
  return { held, planned, unplaced: remaining, window };
}

function notOfferedInWindow(input: PlannerInput, placed: PlacedCourses): string[] {
  const ctx = contextOf(input);
  return placed.unplaced.flatMap((item) => {
    const code = item.placement.courseCode;
    return code !== null && SWAPPABLE_REASONS.includes(item.reason.code) && !placed.window.some((term) => offeredIn(ctx, code, term)) ? [code] : [];
  });
}

type Selection = ReturnType<typeof selectCourses>;
type Select = (excluded: ReadonlySet<string>) => Selection;

function memoized<A, V>(compute: (argument: A) => V, keyOf: (argument: A) => unknown = (argument) => argument): (argument: A) => V {
  const known = new Map<unknown, V>();
  return (argument) => {
    const key = keyOf(argument);
    if (!known.has(key)) known.set(key, compute(argument));
    return known.get(key)!;
  };
}

function selectAndPlace(input: PlannerInput, select: Select) {
  const excluded = new Set<string>();
  for (;;) {
    const selection = select(excluded);
    const placed = placeCourses(input, selection.items);
    const swapped = notOfferedInWindow(input, placed);
    if (!swapped.length) return { selection, placed, excluded: [...excluded] };
    swapped.forEach((code) => excluded.add(code));
  }
}

const checkInputOf = (input: PlannerInput, terms: readonly BoardTerm[]): PlanCheckInput => ({
  planId: UNSAVED_PLAN_ID,
  rules: input.rules,
  transcript: input.transcript,
  terms,
  catalogCredits: NO_CATALOG_CREDITS,
  currentTerm: input.currentTerm,
});

const courseCodesIn = (terms: readonly GeneratedPlanTermDto[]): string[] => terms.flatMap((t) => t.placements.flatMap((p) => p.courseCode ?? []));

function estimatedGraduationTerm(input: PlannerInput, terms: readonly GeneratedPlanTermDto[], check: PlanIssuesReport): Term | null {
  if (check.issues.some((issue) => issue.code === 'requirement_not_covered')) return null;
  const recorded = [...input.transcript].sort((a, b) => compareTerms(a.term, b.term)).at(-1)?.term;
  const last = terms.at(-1)?.term ?? recorded;
  return last ? copyTerm(last) : null;
}

const underloadedTerms = (issues: readonly PlanIssue[]) => issues.flatMap(({ code, term, limit, citation }) => (code === 'load_below_minimum' && term !== null ? [{ term, limit, citation }] : []));

function termUnderloadedByGoal({ placed: { planned }, report: { issues } }: Planned, planAt: PlanAt): GoalNotMetDto[] {
  const beforeTheLast = new Set(planned.slice(0, -1).map((t) => termKey(t.term)));
  const underloaded = underloadedTerms(issues).filter(({ term }) => beforeTheLast.has(termKey(term)));
  if (!underloaded.length) return [];
  const lightAnyway = new Set(underloadedTerms(planAt(null).report.issues).map(({ term }) => termKey(term)));
  const light = underloaded.find(({ term }) => !lightAnyway.has(termKey(term)));
  return light ? [goalNotMet('credits_per_term_underloads_term', { term: light.term, limit: light.limit, citation: light.citation })] : [];
}

const goalNotMet = (code: GoalNotMetDto['code'], fields: Partial<GoalNotMetDto>): GoalNotMetDto => ({
  code,
  term: null,
  limit: null,
  citation: null,
  courseCodes: [],
  suggestedCreditsPerTerm: null,
  blockingRules: [],
  internshipTerm: null,
  ...fields,
});

function creditGoalNotMet({ input: { rules, goal }, planAt }: Planner, plan: Planned): GoalNotMetDto[] {
  const wanted = goal.creditsPerTerm;
  const trainingType = rules.trainingType;
  if (wanted === null || trainingType === null) return [];
  for (const { term } of plan.placed.planned) {
    const { min, max } = creditCaps({ ...rules, trainingType }, term);
    if (wanted > max) return [goalNotMet('credits_per_term_above_cap', { term: copyTerm(term), limit: max, citation: CITATIONS.creditCaps })];
    if (min !== null && wanted < min) return [goalNotMet('credits_per_term_below_minimum', { term: copyTerm(term), limit: min, citation: minimumCitation(rules, term) })];
  }
  return termUnderloadedByGoal(plan, planAt);
}

const meets = (target: Term, { estimated }: Planned): boolean => estimated !== null && compareTerms(estimated, target) <= 0;

function targetNotReachable(planner: Planner, plan: Planned): GoalNotMetDto[] {
  const target = planner.input.goal.targetGraduationTerm;
  if (target === null || meets(target, plan)) return [];
  const { planned } = plan.placed;
  const first = planned[0]?.term;
  const limit = first ? loadLimit(planner.input, first) : null;
  return [
    goalNotMet('target_not_reachable', {
      term: copyTerm(target),
      limit: limit?.goal ?? null,
      courseCodes: courseCodesIn(planned.filter((t) => compareTerms(t.term, target) > 0)),
      ...causeOfMissing(target, limit, planner),
    }),
  ];
}

const loadsToTry = ({ goal, minimum, cap }: LoadLimit): number[] => Array.from({ length: cap }, (_, i) => i + 1).filter((load) => load > goal && load >= minimum);

function loadToOffer(target: Term, limit: LoadLimit, planAt: PlanAt): number | undefined {
  const loads = loadsToTry(limit);
  const reaches = (load: number) => meets(target, planAt(load));
  return loads.find((load) => reaches(load) && !termUnderloadedByGoal(planAt(load), planAt).length) ?? loads.find(reaches);
}

function causeOfMissing(target: Term, limit: LoadLimit | null, planner: Planner): Partial<GoalNotMetDto> {
  const suggestedCreditsPerTerm = limit && loadToOffer(target, limit, planner.planAt);
  if (suggestedCreditsPerTerm) return { suggestedCreditsPerTerm };
  const needed = withoutReplaceableCourses(target, planner);
  const unlimited = needed.planAt(NO_LIMIT);
  if (meets(target, unlimited)) return meets(target, needed.planAt(null)) ? {} : { citation: CITATIONS.creditCaps };
  return { blockingRules: rulesToName(target, needed), internshipTerm: internshipAfter(target, unlimited.selection.items) };
}

const avoiding = (input: PlannerInput, code: string): PlannerInput => ({ ...input, goal: { ...input.goal, coursesToAvoid: [...input.goal.coursesToAvoid, code] } });

function withoutReplaceableCourses(target: Term, planner: Planner, tried: readonly string[] = []): Planner {
  const code = rulesToName(target, planner).flatMap(({ courseCode }) => courseCode ?? []).find((named) => !tried.includes(named));
  if (code === undefined) return planner;
  const without = plannerFor(avoiding(planner.input, code));
  const inTheWay = coursesInTheWay(target, planner);
  const nothingNewInTheWay = coursesInTheWay(target, without).every((other) => inTheWay.includes(other));
  return withoutReplaceableCourses(target, nothingNewInTheWay ? without : planner, [...tried, code]);
}

function coursesInTheWay(target: Term, planner: Planner): string[] {
  const avoided = planner.planAt(NO_LIMIT).selection.items.filter(({ reason }) => reason.code === 'avoided_but_needed').map(({ placement }) => placement);
  return [...rulesBlocking(target, planner), ...avoided].flatMap(({ courseCode }) => courseCode ?? []);
}

function internshipAfter(target: Term, items: readonly PlannedItem[]): Term | null {
  const [chosen] = items.flatMap((item) => pinnedTermOf(item) ?? []);
  return chosen && compareTerms(chosen, target) > 0 ? copyTerm(chosen) : null;
}

const rulesToName = (target: Term, planner: Planner): BlockingRuleDto[] => rulesBlocking(target, planner).slice(0, MAX_BLOCKING_RULES);

function rulesBlocking(target: Term, { input, planAt }: Planner): BlockingRuleDto[] {
  const { held, planned, unplaced } = planAt(NO_LIMIT).placed;
  const board = asBoard([...held, ...planned]);
  const onTime = board.filter(({ term }) => compareTerms(term, target) <= 0);
  const late = [...unplaced.map((item) => item.placement), ...board.filter((t) => !onTime.includes(t)).flatMap((t) => t.placements).reverse()];
  const lateCodes = new Set(late.flatMap((p) => p.courseCode ?? []));
  const inTarget = onTime.find(({ term }) => compareTerms(term, target) === 0) ?? emptyBoardTerm(target);
  const { issues } = checkPlan(checkInputOf(input, [...onTime.filter((t) => t !== inTarget), { ...inTarget, placements: [...inTarget.placements, ...late] }]));
  return issues
    .filter((issue) => issue.kind === 'violation' && issue.courseCode !== null && lateCodes.has(issue.courseCode) && !onlyWaitsFor(lateCodes, issue))
    .map(toBlockingRule);
}

function onlyWaitsFor(late: ReadonlySet<string>, { missingCourseCodes, afterCourseCode }: PlanIssue): boolean {
  const awaited = afterCourseCode === null ? missingCourseCodes : [afterCourseCode];
  return awaited.length > 0 && awaited.every((code) => late.has(code));
}

const toBlockingRule = ({ code, courseCode, missingCourseCodes, offeredTermNumbers, limit, requiredTerm, afterCourseCode, citation }: PlanIssue): BlockingRuleDto => ({
  code,
  courseCode,
  missingCourseCodes,
  offeredTermNumbers,
  limit,
  requiredTerm,
  afterCourseCode,
  citation,
});

const graduationNotReached = (estimated: Term | null, notPlaced: readonly string[]): GoalNotMetDto[] =>
  estimated === null ? [goalNotMet('graduation_not_reached', { limit: MAX_BOARD_TERMS, citation: CITATIONS.planModel, courseCodes: [...notPlaced] })] : [];

const asBoard = (terms: readonly GeneratedPlanTermDto[]): BoardTerm[] =>
  terms.map(({ term, placements: tiles }) => ({ term, placements: tiles.map(({ kind, courseCode, requirementGroupId, credits }) => ({ kind, courseCode, requirementGroupId, credits })) }));

function emptyTermsOf({ planned, window }: PlacedCourses): Term[] {
  const last = planned.at(-1)?.term;
  const plannedKeys = new Set(planned.map((t) => termKey(t.term)));
  return last ? window.filter((term) => compareTerms(term, last) < 0 && !plannedKeys.has(termKey(term))).map(copyTerm) : [];
}

const emptyBoardTerm = (term: Term): BoardTerm => ({ term: copyTerm(term), placements: [] });

interface Planned extends ReturnType<typeof selectAndPlace> {
  terms: GeneratedPlanTermDto[];
  emptyTerms: Term[];
  report: PlanIssuesReport;
  estimated: Term | null;
}

type PlanAt = (creditsPerTerm: number | null) => Planned;

interface Planner {
  input: PlannerInput;
  planAt: PlanAt;
}

function plannerFor(input: PlannerInput): Planner {
  const select: Select = memoized((excluded) => selectCourses(input, excluded), (excluded) => [...excluded].join());
  const planAt: PlanAt = memoized((creditsPerTerm) => {
    const chosen = selectAndPlace({ ...input, goal: { ...input.goal, creditsPerTerm } }, select);
    const terms = [...chosen.placed.held, ...chosen.placed.planned];
    const emptyTerms = emptyTermsOf(chosen.placed);
    const report = checkPlan(checkInputOf(input, [...asBoard(terms), ...emptyTerms.map(emptyBoardTerm)]));
    return { ...chosen, terms, emptyTerms, report, estimated: estimatedGraduationTerm(input, terms, report) };
  });
  return { input, planAt };
}

export function generatePlan(input: PlannerInput): GeneratedPlanDto {
  const planner = plannerFor(input);
  const plan = planner.planAt(input.goal.creditsPerTerm);
  const { selection, placed, excluded, terms, emptyTerms, report, estimated } = plan;
  const noTermFound = [
    ...excluded.map((courseCode) => leftOutOf('no_term_found', { courseCode })),
    ...placed.unplaced.map((item) => leftOutOf('no_term_found', { courseCode: item.placement.courseCode, requirementGroupId: item.placement.requirementGroupId })),
  ];
  return {
    programCode: input.rules.programCode,
    cohortYear: input.rules.cohortYear,
    terms,
    emptyTerms,
    check: { trainingType: report.trainingType, terms: report.terms, issues: report.issues, coverage: report.coverage },
    leftOut: [...inProgressInEarlierTerms(input), ...selection.leftOut, ...noTermFound],
    estimatedGraduationTerm: estimated,
    goalNotMet: [
      ...creditGoalNotMet(planner, plan),
      ...targetNotReachable(planner, plan),
      ...graduationNotReached(estimated, noTermFound.flatMap((l) => l.courseCode ?? [])),
    ],
  };
}
