<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAsyncLoad } from '../async-load.js';
import type { DegreeAudit } from '../audit/api.js';
import { stateOfPlacement, type CourseState } from '../components/course-state.js';
import { fetchCurriculum } from '../curriculum/api.js';
import { courseName, groupColour, localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termKey, termName, weekOneOf, type Term } from '../terms.js';
import type { GeneratedPlacement, GeneratedPlan, GeneratePlanBody, GoalNotMet, LeftOut, PlacementReasonCode, PlanIssue } from './api.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { compareTerms } from './board.js';
import CreditBar from './CreditBar.vue';
import { termsAfterTarget } from './generator.js';
import IssueCard from './IssueCard.vue';
import IssueCounts from './IssueCounts.vue';
import { capOf, meter } from './issue-view.js';
import { PLANNER_MESSAGES, type IssueContext } from './messages.js';
import PlanBoard, { type BoardTerm, type BoardTile } from './PlanBoard.vue';
import { courseMap, earnedCredits } from './present.js';
import UnknownIssueList from './UnknownIssueList.vue';

const props = defineProps<{ plan: GeneratedPlan; goal: GeneratePlanBody; audit?: DegreeAudit | null }>();
const locale = useLocale();
const m = useMessages(GENERATOR_MESSAGES);
const planner = useMessages(PLANNER_MESSAGES);
const { data: curriculum } = useAsyncLoad(
  'the curriculum for the generated plan',
  () => fetchCurriculum(props.plan.programCode, props.plan.cohortYear),
);
const catalog = computed(() => courseMap(curriculum.value?.requirementGroups ?? []));
const nameOf = (term: Term) => termName(term, locale.lang);
const groupNames = computed(() => new Map(props.plan.check.coverage.groups.map((group) => [group.id, localGroupName(group, locale.lang)])));
const earned = computed(() => (props.audit && props.audit.curriculumCode === curriculum.value?.code ? earnedCredits(props.audit).total : null));
const groupName = (id: string | null) => groupNames.value.get(id ?? '') ?? planner.value.slotGroupUnknown;
const late = computed(() => termsAfterTarget(props.goal.targetGraduationTerm, props.plan.estimatedGraduationTerm));

const loads = computed(() => new Map(props.plan.check.terms.map((load) => [termKey(load.term), load])));
const ROUTINE_REASONS: ReadonlySet<PlacementReasonCode> = new Set(['compulsory', 'group_elective']);
const heading = ref<HTMLHeadingElement | null>(null);
const checkHeading = ref<HTMLHeadingElement | null>(null);
defineExpose({ focus: () => heading.value?.focus() });

const groups = computed(() => new Map(props.plan.check.coverage.groups.map((group) => [group.id, group])));

function stateOfGenerated(placement: GeneratedPlacement, issues: readonly PlanIssue[]): CourseState {
  const state = stateOfPlacement(issues, { vacant: placement.kind === 'slot' });
  return state.kind === 'planned' && placement.reason.code === 'in_progress' ? { kind: 'inProgress' } : state;
}

function boardTile(placement: GeneratedPlacement, position: number, term: Term): BoardTile {
  const course = catalog.value.get(placement.courseCode ?? '');
  const slotGroup = groups.value.get(placement.requirementGroupId ?? '');
  const slot = placement.kind === 'slot';
  const group = slot ? (slotGroup ? groupColour(slotGroup) : null) : (course?.colour ?? null);
  const why = reasonText(placement);
  const issues = props.plan.check.issues.filter((issue) => issue.position === position && issue.term && compareTerms(issue.term, term) === 0);
  return {
    hook: 'generated-placement',
    code: slot ? planner.value.electives : (placement.courseCode ?? '?'),
    name: slot ? groupName(placement.requirementGroupId ?? null) : course ? courseName(course.course, locale.lang) : null,
    credits: slot ? (placement.credits ?? null) : (course?.course.credits ?? null),
    group,
    vacant: slot,
    state: stateOfGenerated(placement, issues),
    why: [...issues.filter(({ kind }) => kind !== 'unknown').map(issueText), why].join('\n'),
    note: ROUTINE_REASONS.has(placement.reason.code) ? null : why,
  };
}

const board = computed<BoardTerm[]>(() => {
  const empty = props.plan.emptyTerms.map((term) => ({ term, placements: [] as GeneratedPlacement[] }));
  return [...props.plan.terms, ...empty].sort((a, b) => compareTerms(a.term, b.term)).map(({ term, placements }) => {
    const load = loads.value.get(termKey(term)) ?? null;
    const inTerm = props.plan.check.issues.filter((issue) => issue.term && compareTerms(issue.term, term) === 0);
    const whole = inTerm.filter((issue) => issue.position === null);
    return {
      key: termKey(term),
      hook: `generated-term-${termKey(term)}`,
      name: nameOf(term),
      when: planner.value.termWeekOne(weekOneOf(term)),
      summer: load?.kind === 'summer',
      load: load && {
        atLeast: whole.some((issue) => issue.code === 'load_not_checked'),
        caps: load.caps ? planner.value.caps(load.caps.min, load.caps.max) : planner.value.capsUnknown,
        credits: load.credits,
        max: load.caps?.max ?? null,
      },
      meter: meter(load, load?.credits ?? 0),
      cap: capOf(inTerm, load?.credits ?? 0),
      issues: whole,
      tiles: placements.map((placement, position) => boardTile(placement, position, term)),
    };
  });
});
const filledLoads = computed(() => props.plan.check.terms.map(({ credits }) => credits).filter((credits) => credits > 0));
const issues = computed(() => ({
  violation: props.plan.check.issues.filter((issue) => issue.kind === 'violation'),
  flag: props.plan.check.issues.filter((issue) => issue.kind === 'flag'),
  unknown: props.plan.check.issues.filter((issue) => issue.kind === 'unknown'),
}));
const listed = computed(() => [...issues.value.violation, ...issues.value.flag]);
const issueContext: IssueContext = {
  requirementName: (issue) => groupNames.value.get(issue.requirementGroupId ?? '') ?? (issue.combinedMinimumId ? planner.value.together : null),
};
const issueText = (issue: PlanIssue) => planner.value.issue[issue.code](issue, issueContext);
const issuePlace = (issue: PlanIssue) => issue.term ? nameOf(issue.term) : null;

function reasonText(placement: GeneratedPlacement): string {
  const { reason } = placement;
  return m.value.placementReason[reason.code]({
    group: groupName(reason.requirementGroupId),
    course: reason.courseCode,
    term: reason.term ? nameOf(reason.term) : null,
    credits: placement.credits ?? null,
  });
}

function goalText({ code, term, limit, courseCodes }: GoalNotMet): string {
  return m.value.goalNotMet[code]({
    requested: props.goal.creditsPerTerm,
    term: term ? nameOf(term) : null,
    limit,
    load: term ? loads.value.get(termKey(term))?.credits ?? null : null,
    courses: courseCodes,
  });
}

function leftOutText({ reason, courseCode, requirementGroupId }: LeftOut): string {
  return m.value.leftOut[reason.code]({
    group: groupName(requirementGroupId),
    course: courseCode,
    term: reason.term ? nameOf(reason.term) : null,
    credits: null,
  });
}
</script>

<template>
  <div class="generated-preview" data-test="generated-preview">
    <header class="answer">
      <div class="answer-text">
        <h2 ref="heading" tabindex="-1" data-test="estimated-graduation">{{ plan.estimatedGraduationTerm ? m.graduation(nameOf(plan.estimatedGraduationTerm)) : m.noGraduation }}</h2>
        <ul class="figures">
          <li v-if="late">{{ m.afterTarget(late) }}</li>
          <li>{{ m.termsLeft(board.length) }}</li>
          <li v-if="filledLoads.length">{{ m.creditsPerTerm(Math.min(...filledLoads), Math.max(...filledLoads)) }}</li>
        </ul>
        <button v-if="listed.length" class="attention press" type="button" data-test="generator-attention" @click="checkHeading?.focus()">
          <IssueCounts :count="(kind) => (kind === 'unknown' ? 0 : issues[kind].length)" />
        </button>
      </div>
      <div class="answer-acts"><slot name="actions" /></div>
    </header>

    <section v-if="plan.goalNotMet.length" class="callout warn" aria-labelledby="goals-not-met">
      <Icon name="alert" />
      <div>
        <h3 id="goals-not-met">{{ m.goals }}</h3>
        <ul class="plain">
          <li v-for="(entry, index) in plan.goalNotMet" :key="index" data-test="unmet-goal">{{ goalText(entry) }} <small v-if="entry.citation">{{ entry.citation }}</small></li>
        </ul>
      </div>
    </section>

    <div class="details">
      <section class="card detail" aria-labelledby="generated-check">
        <h3 id="generated-check" ref="checkHeading" tabindex="-1">{{ m.checkHeading }}</h3>
        <ul class="plain verdict">
          <li data-test="generator-verdict">{{ planner.graduation[plan.check.coverage.graduation] }}</li>
          <li v-if="plan.emptyTerms.length" data-test="empty-terms">{{ m.emptyTerms(plan.emptyTerms.map(nameOf)) }}</li>
        </ul>
        <CreditBar :coverage="plan.check.coverage" :earned="earned" data-test="generated-credits" />
        <ul v-if="listed.length" class="issue-list">
          <IssueCard v-for="(issue, index) in listed" :key="index" :issue="issue" :text="issueText(issue)" :place="issuePlace(issue)" />
        </ul>
        <details v-if="issues.unknown.length">
          <summary><Icon name="chev" size="sm" />{{ planner.kinds.unknown }} ({{ issues.unknown.length }})</summary>
          <UnknownIssueList :issues="issues.unknown" />
        </details>
      </section>
      <section v-if="plan.leftOut.length" class="card detail" aria-labelledby="generated-left-out">
        <h3 id="generated-left-out">{{ m.leftOutHeading }}</h3>
        <ul class="plain">
          <li v-for="(entry, index) in plan.leftOut" :key="index" data-test="generator-left-out">{{ leftOutText(entry) }}</li>
        </ul>
      </section>
    </div>

    <p v-if="!board.length" class="nothing">{{ m.noPlacements }}</p>
    <PlanBoard v-else :terms="board" id-prefix="generated" />
  </div>
</template>

<style scoped>
.generated-preview { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.answer { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; padding: 12px 0; background: var(--bg); border-bottom: 1px solid var(--line); }
.answer-text { min-width: 0; }
.answer h2 { font-size: var(--fs-2xl); line-height: 1.25; }
.answer h2:focus { outline: none; }
.answer-acts { display: flex; gap: 8px; }
.attention { margin-top: 8px; padding: 0; border: 0; border-radius: var(--r-pill); background: none; font: inherit; cursor: pointer; }
.attention:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.detail h3 { scroll-margin-top: 140px; }
.detail h3:focus { outline: none; }
.figures { list-style: none; margin: 4px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0 16px; font-size: var(--fs-md); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; font-size: var(--fs-md); color: var(--ink-2); overflow-wrap: anywhere; }
.plain small { font-size: var(--fs-sm); color: var(--ink-3); }
.callout h3, .detail h3 { margin: 0; font-size: var(--fs-md); font-weight: 600; }
.callout .plain { margin-top: 4px; }
.details { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr)); gap: 16px; align-items: start; }
.detail { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 16px; }
.issue-list { list-style: none; margin: 0; padding: 0; }
.nothing { margin: 0; color: var(--ink-2); }
summary { display: flex; align-items: center; gap: 8px; list-style: none; cursor: pointer; font-size: var(--fs-md); font-weight: 600; }
summary::-webkit-details-marker { display: none; }
summary .icon { transition: transform var(--dur-small) var(--ease-spring); }
details[open] summary .icon { transform: rotate(90deg); }
details[open] { display: grid; gap: 8px; }
@media (max-width: 960px) { .answer { top: var(--topbar-height, 55px); } }
@media (max-width: 620px) { .answer h2 { font-size: var(--fs-xl); } .answer-acts { width: 100%; } }
</style>
