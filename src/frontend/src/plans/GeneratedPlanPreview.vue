<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAsyncLoad } from '../async-load.js';
import LoadFailed from '../components/LoadFailed.vue';
import { fetchCurriculum } from '../curriculum/api.js';
import { courseName, localGroupName } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import { termKey, termName, type Term } from '../terms.js';
import type { BlockingRule, GeneratedPlacement, GeneratedPlan, GeneratePlanBody, GoalNotMet, LeftOut, PlanIssue } from './api.js';
import CapMeter from './CapMeter.vue';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { compareTerms } from './board.js';
import { termsAfterTarget } from './generator.js';
import IssueCard from './IssueCard.vue';
import IssueCounts from './IssueCounts.vue';
import { capOf, meter } from './issue-view.js';
import { PLANNER_MESSAGES, type IssueContext } from './messages.js';
import { courseMap } from './present.js';
import UnknownIssueList from './UnknownIssueList.vue';

interface UnmetGoal {
  text: string;
  citation: string | null;
  suggested?: number | null;
}

const props = defineProps<{ plan: GeneratedPlan; goal: GeneratePlanBody }>();
defineEmits<{ planWith: [credits: number] }>();
const locale = useLocale();
const m = useMessages(GENERATOR_MESSAGES);
const planner = useMessages(PLANNER_MESSAGES);
const { data: curriculum, status: namesStatus, reload: reloadNames } = useAsyncLoad(
  'the curriculum for the generated plan',
  () => fetchCurriculum(props.plan.programCode, props.plan.cohortYear),
);
const termsHeading = ref<HTMLElement | null>(null);
const retryNames = runThenFocus(reloadNames, termsHeading);
const catalog = computed(() => courseMap(curriculum.value?.requirementGroups ?? []));
const nameOf = (term: Term) => termName(term, locale.lang);
const groupNames = computed(() => new Map(props.plan.check.coverage.groups.map((group) => [group.id, localGroupName(group, locale.lang)])));
const minimumNames = computed(() => new Map(props.plan.check.coverage.combinedMinimums.map((minimum) => [minimum.id, minimum.name])));
const groupName = (id: string | null) => groupNames.value.get(id ?? '') ?? planner.value.slotGroupUnknown;
const late = computed(() => termsAfterTarget(props.goal.targetGraduationTerm, props.plan.estimatedGraduationTerm));

const loads = computed(() => new Map(props.plan.check.terms.map((load) => [termKey(load.term), load])));
const rows = computed(() => {
  const empty = props.plan.emptyTerms.map((term) => ({ term, placements: [] }));
  return [...props.plan.terms, ...empty].sort((a, b) => compareTerms(a.term, b.term)).map((row) => {
    const load = loads.value.get(termKey(row.term)) ?? null;
    const issues = props.plan.check.issues.filter((issue) => issue.term && termKey(issue.term) === termKey(row.term));
    const placements = row.placements.map((placement) => ({ placement, course: catalog.value.get(placement.courseCode ?? '')?.course }));
    return { term: row.term, placements, load, meter: meter(load, load?.credits ?? 0), cap: capOf(issues, load?.credits ?? 0) };
  });
});
const issues = computed(() => ({
  violation: props.plan.check.issues.filter((issue) => issue.kind === 'violation'),
  flag: props.plan.check.issues.filter((issue) => issue.kind === 'flag'),
  unknown: props.plan.check.issues.filter((issue) => issue.kind === 'unknown'),
}));
const visibleKinds = ['violation', 'flag'] as const;
const issueContext: IssueContext = {
  requirementName: (issue) => groupNames.value.get(issue.requirementGroupId ?? '') ?? minimumNames.value.get(issue.combinedMinimumId ?? '') ?? null,
};
const issueText = (issue: PlanIssue) => planner.value.issue[issue.code](issue, issueContext);
const issuePlace = (issue: PlanIssue) => issue.term ? nameOf(issue.term) : planner.value.wholePlan;
const unknownItems = computed(() => issues.value.unknown.map((issue) => ({ text: issueText(issue), place: issuePlace(issue) })));

function reasonText(placement: GeneratedPlacement): string {
  const { reason } = placement;
  return m.value.placementReason[reason.code]({
    group: groupName(reason.requirementGroupId),
    course: reason.courseCode,
    term: reason.term ? nameOf(reason.term) : null,
    credits: placement.credits ?? null,
  });
}

const unmetGoals = computed(() => props.plan.goalNotMet.flatMap((goal): UnmetGoal[] => {
  const causes = causesOf(goal);
  return causes.length ? causes : [{ text: goalText(goal), citation: goal.citation, suggested: goal.suggestedCreditsPerTerm }];
}));

function causesOf({ term, internshipTerm, blockingRules }: GoalNotMet): UnmetGoal[] {
  return [
    ...(internshipTerm ? [{ text: m.value.internshipAfterTarget(nameOf(internshipTerm)), citation: null }] : []),
    ...blockingRules.map((rule) => ({ text: ruleText(rule, term!), citation: rule.citation })),
  ];
}

function ruleText(rule: BlockingRule, target: Term): string {
  const wording = m.value.blockingRule[rule.code];
  return wording ? wording(rule, nameOf(target)) : planner.value.issue[rule.code]({ ...rule, term: target, credits: null }, issueContext);
}

function goalText({ code, term, limit, citation, suggestedCreditsPerTerm }: GoalNotMet): string {
  const { estimatedGraduationTerm } = props.plan;
  return m.value.goalNotMet[code]({
    requested: props.goal.creditsPerTerm,
    term: term ? nameOf(term) : null,
    limit,
    load: term ? loads.value.get(termKey(term))?.credits ?? null : null,
    graduation: estimatedGraduationTerm ? nameOf(estimatedGraduationTerm) : null,
    suggested: suggestedCreditsPerTerm,
    capped: citation !== null,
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
    <section class="card preview-summary">
      <h3 data-test="estimated-graduation">{{ plan.estimatedGraduationTerm ? m.graduation(nameOf(plan.estimatedGraduationTerm)) : m.noGraduation }}</h3>
      <p v-if="late" class="t2">{{ m.afterTarget(late) }}</p>
      <p v-if="plan.emptyTerms.length" class="t2" data-test="empty-terms">{{ m.emptyTerms(plan.emptyTerms.map(nameOf)) }}</p>
      <div v-if="plan.goalNotMet.length" class="goals">
        <h4>{{ m.goals }}</h4>
        <ul>
          <li v-for="({ text, citation, suggested }, index) in unmetGoals" :key="index" data-test="unmet-goal">
            {{ text }}
            <span v-if="citation" class="t3 small">{{ citation }}</span>
            <button v-if="suggested" type="button" class="btn sm" @click="$emit('planWith', suggested)">{{ m.planWith(suggested) }}</button>
          </li>
        </ul>
      </div>
    </section>

    <div class="preview-columns">
      <section class="preview-column" aria-labelledby="generated-terms">
        <h3 id="generated-terms" ref="termsHeading" tabindex="-1">{{ m.terms }}</h3>
        <LoadFailed v-if="namesStatus === 'failed'" :text="m.namesFailed" data-test="generator-names-failed" @retry="retryNames" />
        <p v-if="!rows.length" class="t2">{{ m.noPlacements }}</p>
        <article v-for="row in rows" :key="termKey(row.term)" class="card generated-term" :data-test="`generated-term-${termKey(row.term)}`">
          <header class="term-header">
            <h4>{{ nameOf(row.term) }}</h4>
            <p v-if="row.load" class="small t2">
              {{ planner.credits(row.load.credits) }} · {{ row.load.caps ? planner.caps(row.load.caps.min, row.load.caps.max) : planner.capsUnknown }}
            </p>
          </header>
          <CapMeter v-if="row.meter" :meter="row.meter" :cap="row.cap" variant="shared" />
          <p v-if="!row.placements.length" class="t2 small" data-test="empty-term">{{ m.emptyTerm }}</p>
          <ul v-else class="placements">
            <li v-for="({ placement, course }, index) in row.placements" :key="index" data-test="generated-placement">
              <div class="placement-label">
                <template v-if="placement.kind === 'course'">
                  <b class="mono">{{ placement.courseCode }}</b>
                  <span v-if="course">{{ courseName(course, locale.lang) }}</span>
                  <span v-if="course" class="small t2">{{ planner.credits(course.credits) }}</span>
                </template>
                <template v-else>
                  <b>{{ planner.slot(groupName(placement.requirementGroupId ?? null)) }}</b>
                  <span v-if="placement.credits != null" class="small t2">{{ planner.credits(placement.credits) }}</span>
                </template>
              </div>
              <p class="t2 small">{{ reasonText(placement) }}</p>
            </li>
          </ul>
        </article>
      </section>

      <div class="preview-column">
        <section v-if="plan.leftOut.length" class="card preview-summary" aria-labelledby="generated-left-out">
          <h3 id="generated-left-out">{{ m.leftOutHeading }}</h3>
          <ul>
            <li v-for="(entry, index) in plan.leftOut" :key="index" data-test="generator-left-out">{{ leftOutText(entry) }}</li>
          </ul>
        </section>
        <section class="card preview-summary" aria-labelledby="generated-check">
          <h3 id="generated-check">{{ m.checkHeading }}</h3>
          <p class="t2" data-test="generator-verdict">{{ planner.graduation[plan.check.coverage.graduation] }}</p>
          <IssueCounts :count="(kind) => issues[kind].length" />
          <template v-for="kind in visibleKinds" :key="kind">
            <div v-if="issues[kind].length" class="issue-group">
              <h4>{{ planner.kindHeadings[kind] }}</h4>
              <ul class="issue-list">
                <IssueCard v-for="(issue, index) in issues[kind]" :key="index" :issue="issue" :text="issueText(issue)" :place="issuePlace(issue)" variant="shared" />
              </ul>
            </div>
          </template>
          <div v-if="unknownItems.length" class="issue-group">
            <h4>{{ planner.kindHeadings.unknown }}</h4>
            <UnknownIssueList :items="unknownItems" />
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.generated-preview, .preview-column { display: grid; align-content: start; gap: 12px; min-width: 0; }
.preview-columns { display: grid; gap: 16px; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
.preview-summary, .generated-term { display: grid; gap: 10px; padding: 16px; min-width: 0; overflow-wrap: anywhere; }
.preview-summary h3, .preview-summary h4, .preview-column h3, .term-header h4 { margin: 0; }
.preview-summary ul:not(.issue-list) { margin-block: 6px 0; padding-inline-start: 20px; }
.goals li + li { margin-top: 6px; }
.goals li > span { display: block; }
.goals li > .btn { display: flex; margin-top: 6px; }
.term-header, .placement-label { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
.term-header { justify-content: space-between; }
.placements, .issue-list { list-style: none; padding: 0; margin: 0; }
.placements li { border-top: 1px solid var(--edge); padding-block: 9px; }
.placements li:last-child { padding-bottom: 0; }
.issue-group, .issue-list { display: grid; gap: 6px; }
@media (max-width: 900px) {
  .preview-columns { grid-template-columns: minmax(0, 1fr); }
}
</style>
