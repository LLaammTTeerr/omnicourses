<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import PrintButton from '../components/PrintButton.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import Skeleton from '../components/Skeleton.vue';
import { runThenFocus } from '../focus.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { termKey, termName } from '../terms.js';
import type { CapRule, CombinedMinimumCoverage, CourseCoverage, GroupCoverage } from './api.js';
import AuditCourseDrawer from './AuditCourseDrawer.vue';
import AuditGate from './AuditGate.vue';
import AuditGroup from './AuditGroup.vue';
import CourseOutcome from './CourseOutcome.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { conditionLabel, coursesOf, formatAverage, groupBlocks, hasCreditsLeftOutOfLoad, hasPassedCreditsLeftOut, inSchoolCheckOrder, passedByGroup, pendingNote, unfinishedOptions, useAudit, withoutOwnRow } from './present.js';

const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);
const retry = runThenFocus(reload, heading);
usePageTitle(() => m.value.auditTitle);

const blocks = computed(() => (audit.value ? groupBlocks(audit.value) : []));
const hasTranscript = computed(() => (audit.value?.terms.length ?? 0) > 0);
const toggled = ref(new Map<string, boolean>());
const isOpen = (group: GroupCoverage): boolean => toggled.value.get(group.id) ?? (hasTranscript.value && !(group.met && group.requiredCredits !== null) && (coursesOf(group).open.length > 0 || unfinishedOptions(group, locale.lang) !== null));
const toggle = (group: GroupCoverage): void => void toggled.value.set(group.id, !isOpen(group));

const drawer = shallowRef<{ course: CourseCoverage; colour: GroupId } | null>(null);

const GROUP_HASH = '#group-';
const route = useRoute();
watch(
  () => [status.value, route.hash] as const,
  async ([loaded, hash]) => {
    if (loaded !== 'loaded' || !hash) return;
    if (hash.startsWith(GROUP_HASH)) toggled.value.set(hash.slice(GROUP_HASH.length), true);
    await nextTick();
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  },
  { immediate: true, flush: 'post' },
);

const average = (value: number | null) => formatAverage(value, locale.lang);
const conditions = computed(() => {
  const a = audit.value;
  if (!a) return null;
  const { unmet, met, notChecked } = a.graduation;
  return { unmet: withoutOwnRow(a, unmet), met: withoutOwnRow(a, met), notChecked: inSchoolCheckOrder(notChecked), all: [...unmet, ...met, ...notChecked] };
});
const togetherBar = (combined: CombinedMinimumCoverage): BarSegment[] => [
  { key: 'passed', value: combined.credits, tone: 'neutral' },
  { key: 'in-progress', value: combined.inProgressCredits, tone: 'planned' },
];
const brokenRules = computed(() => [...new Set((audit.value?.terms ?? []).flatMap((term) => term.capViolations.map((violation) => violation.rule)))] as CapRule[]);
const violations = computed(() => (audit.value?.terms ?? []).flatMap(({ term, capViolations }) => capViolations.map((violation) => ({ key: `${termKey(term)}-${violation.rule}`, term, violation }))));
const warnings = computed(() => {
  const listed = new Set(audit.value?.unmatchedCourses.map((course) => course.code));
  return (audit.value?.warnings ?? []).filter((warning) => warning.code !== 'not_in_curriculum' || !listed.has(warning.courseCode));
});
</script>

<template>
  <div class="page audit-page">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.auditTitle }}</h1>
        <p v-if="audit" data-test="who">{{ m.curriculum(audit.curriculumCode, audit.credits.yearLevel) }}</p>
        <p v-else-if="status === 'loading'"><Skeleton width="160px" /></p>
      </div>
      <div class="head-actions">
        <RouterLink class="btn" :to="{ name: 'grades' }">{{ m.gradesTitle }}</RouterLink>
        <RouterLink class="btn" :to="{ name: 'transcript' }"><Icon name="file" size="sm" />{{ m.openTranscript }}</RouterLink>
        <PrintButton />
      </div>
    </header>

    <AuditGate :status="status" :data="data" @retry="retry">
      <template #skeleton>
        <div class="stack">
          <Skeleton shape="block" height="220px" />
          <div class="card flush"><Skeleton shape="row" :count="8" :columns="4" /></div>
        </div>
      </template>
      <template #default="{ audit: a }">
        <section id="graduation" class="card au-summary" aria-labelledby="au-graduation-title" data-test="graduation">
          <div class="au-title">
            <h2 id="au-graduation-title">{{ m.graduation }}</h2>
            <span :class="['chip', a.graduation.status === 'done' ? 'ok' : undefined]" data-test="graduation-status">{{ a.graduation.status === 'done' ? m.graduationDone : m.graduationNotYet }}</span>
          </div>
          <div :class="['au-figures', { alone: a.gpa.accumulatedAverage === null }]">
            <div class="au-credits" data-test="credits">
              <div class="au-line">
                <b class="hero" data-test="credits-toward-total">{{ m.creditsOf(a.credits.towardTotal, a.credits.totalRequired) }}</b>
                <span v-if="a.credits.remaining !== null" class="t2" data-test="credits-remaining">{{ m.remaining(a.credits.remaining) }}</span>
              </div>
              <ProgressBar
                v-if="a.credits.totalRequired !== null"
                size="large"
                :label="m.creditsTitle"
                :max="a.credits.totalRequired"
                :value="a.credits.towardTotal"
                :segments="[...passedByGroup(a), { key: 'in-progress', value: a.credits.inProgressTowardTotal, tone: 'planned' }]"
                amount="none"
              />
              <span v-if="a.credits.inProgressTowardTotal" class="small t2" data-test="credits-in-progress">{{ m.inProgress(a.credits.inProgressTowardTotal) }}</span>
            </div>
            <div v-if="a.gpa.accumulatedAverage !== null" class="au-gpa" data-test="gpa">
              <span class="small t2">{{ m.cumulativeGpa }}</span>
              <span class="au-line"><b class="hero" data-test="gpa-accumulated-average">{{ average(a.gpa.accumulatedAverage) }}</b><span class="t3">{{ m.outOfTen }}</span></span>
              <span v-if="a.gpa.classification" class="small" data-test="gpa-classification">{{ m.classifications[a.gpa.classification] }}</span>
            </div>
          </div>

          <div v-if="conditions" class="au-conditions">
            <div v-if="conditions.unmet.length" data-test="conditions-unmet">
              <h3>{{ m.unmetTitle }}</h3>
              <ul><li v-for="c in conditions.unmet" :key="c.id">{{ conditionLabel(a, c, m, locale.lang) }}</li></ul>
            </div>
            <div v-if="conditions.met.length" data-test="conditions-met">
              <h3>{{ m.met }}</h3>
              <ul><li v-for="c in conditions.met" :key="c.id"><Icon name="check" size="sm" class="tick" />{{ conditionLabel(a, c, m, locale.lang) }}</li></ul>
            </div>
            <div v-if="conditions.notChecked.length" data-test="conditions-not-checked">
              <h3>{{ m.notCheckedTitle }}</h3>
              <ul><li v-for="c in conditions.notChecked" :key="c.id">{{ conditionLabel(a, c, m, locale.lang) }}</li></ul>
            </div>
          </div>

          <details class="au-basis" data-test="basis">
            <summary><Icon name="chev" size="sm" class="chev" />{{ m.basisTitle }}</summary>
            <dl>
              <dt>{{ m.accumulated }}</dt><dd data-test="credits-accumulated">{{ m.creditsShort(a.credits.accumulated) }}</dd>
              <template v-if="a.credits.accumulated > a.credits.towardTotal"><dt></dt><dd data-test="credits-excluded">{{ m.creditsExcluded(a.credits.accumulated - a.credits.towardTotal) }}</dd></template>
              <dt>{{ m.accumulatedAverage }}</dt><dd>{{ average(a.gpa.accumulatedAverage) }}</dd>
              <dt>{{ m.average }}</dt><dd data-test="gpa-average">{{ average(a.gpa.average) }}</dd>
              <dt>{{ m.fourPoint }}</dt><dd data-test="gpa-four-point">{{ average(a.gpa.accumulatedAverageFourPoint) }}</dd>
              <template v-for="c in conditions?.all" :key="c.id"><dt>{{ conditionLabel(a, c, m, locale.lang) }}</dt><dd>{{ c.citation }}</dd></template>
              <template v-if="brokenRules.length"><dt>{{ m.capBasisTitle }}</dt><dd data-test="cap-basis">{{ m.capPetitionCitation }}</dd></template>
              <template v-for="combined in a.combinedMinimums" :key="combined.id"><dt v-if="combined.officialNotes">{{ combined.name }}</dt><dd v-if="combined.officialNotes">{{ combined.officialNotes }}</dd></template>
            </dl>
          </details>
        </section>

        <section class="card flush" aria-labelledby="au-groups-title">
          <div class="card-head"><h2 id="au-groups-title">{{ m.groupsTitle }}</h2></div>
          <div class="card-rows au-groups">
            <div v-for="block in blocks" :key="block.key" :class="{ 'au-block': block.combined.length }">
              <AuditGroup v-for="shown in block.groups" :key="shown.group.id" :audit="a" :shown="shown" :open="isOpen(shown.group)" @toggle="toggle(shown.group)" @course="drawer = { course: $event, colour: shown.colour }" />
              <div v-for="combined in block.combined" :id="`combined-${combined.id}`" :key="combined.id" class="figure-row au-together" data-test="combined">
                <span class="row-name">{{ m.together }}</span>
                <div class="row-bar au-progress">
                  <ProgressBar :label="m.together" :max="combined.creditsMin" :value="combined.credits" :segments="togetherBar(combined)" amount="none" />
                  <span class="state"><template v-if="combined.met"><Icon name="check" size="sm" class="tick" />{{ m.met }}</template><template v-else>{{ pendingNote(combined, m) }}</template></span>
                </div>
                <span class="figure"><b>{{ combined.credits }}</b><span>/{{ combined.creditsMin }}</span></span>
              </div>
            </div>
          </div>
        </section>

        <section v-if="a.terms.length" class="card flush" aria-labelledby="au-terms-title">
          <div class="card-head"><h2 id="au-terms-title">{{ m.termsTitle }}</h2></div>
          <div class="table-wrap">
            <table class="table au-terms" data-test="terms">
              <thead>
                <tr>
                  <th scope="col">{{ m.term }}</th>
                  <th scope="col" class="r">{{ m.load }}</th>
                  <th scope="col" class="r" :title="m.passedHint" data-test="term-passed-header">{{ m.passed }}</th>
                  <th scope="col" class="r">{{ m.termAverage }}</th>
                  <th scope="col" class="r">{{ m.cumulative }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in a.terms" :key="termKey(t.term)" :data-test="`term-${termKey(t.term)}`">
                  <td class="au-term-name">
                    <b>{{ termName(t.term, locale.lang) }}</b>
                    <span v-if="t.kind === 'summer'" class="small t2"> · {{ m.termKinds.summer }}</span>
                  </td>
                  <td class="r" :data-label="m.load">
                    <span v-for="v in t.capViolations" :key="v.rule" class="mark warn" :title="m.capRules[v.rule](v.credits, v.limit)"><Icon name="alert" size="sm" /><span class="sr-only" data-test="cap-violation">{{ m.capRules[v.rule](v.credits, v.limit) }}</span></span>
                    <span v-if="hasCreditsLeftOutOfLoad(t)" class="mark" :title="m.exemptNotCounted"><Icon name="info" size="sm" /><span class="sr-only" data-test="term-exempt-note">{{ m.exemptNotCounted }}</span></span>
                    <span data-test="term-credits">{{ t.loadCredits }}</span>
                  </td>
                  <td class="r" :data-label="m.passed">
                    <span v-if="hasPassedCreditsLeftOut(t)" class="mark" :title="m.passedHint"><Icon name="info" size="sm" /><span class="sr-only" data-test="term-passed-note">{{ m.passedHint }}</span></span>
                    <span data-test="term-passed">{{ t.passedCredits }}</span>
                  </td>
                  <td class="r" :data-label="m.termAverage" data-test="term-average">{{ average(t.average) }}</td>
                  <td class="r" :data-label="m.cumulative" data-test="term-cumulative">{{ average(t.cumulativeAccumulatedAverage) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <ul v-if="violations.length" class="au-violations" data-test="cap-violations">
            <li v-for="{ key, term, violation } in violations" :key="key"><Icon name="alert" size="sm" /><span><b>{{ termName(term, locale.lang) }}</b> · {{ m.capRules[violation.rule](violation.credits, violation.limit) }}</span></li>
          </ul>
          <p v-for="rule in brokenRules" :key="rule" class="au-route small t2" data-test="cap-route">{{ m.capRoutes[rule] }}</p>
        </section>

        <section v-if="a.unmatchedCourses.length" class="card" aria-labelledby="au-unmatched-title" data-test="unmatched">
          <h2 id="au-unmatched-title">{{ m.unmatchedTitle }}</h2>
          <ul class="au-list outside">
            <li v-for="course in a.unmatchedCourses" :key="course.code">
              <span class="name">{{ course.name }}</span>{{ ' ' }}<span><span class="code">{{ course.code }}</span></span>
              <CourseOutcome :status="course.inProgress ? 'in_progress' : course.passed ? 'passed' : 'failed'" :result="course.result" :grade="course.grade" />
            </li>
          </ul>
        </section>

        <section v-if="warnings.length" class="card" aria-labelledby="au-warnings-title" data-test="warnings">
          <h2 id="au-warnings-title">{{ m.warningsTitle }}</h2>
          <ul class="au-list"><li v-for="w in warnings" :key="`${w.code}-${w.courseCode}`">{{ m.warnings[w.code](w) }}</li></ul>
        </section>
        <AuditCourseDrawer :audit="a" :shown="drawer" @close="drawer = null" />
      </template>
    </AuditGate>
  </div>
</template>

<style scoped>
.au-summary { display: grid; gap: 22px; scroll-margin-top: 16px; }
.au-title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; }
.au-title .chip { white-space: normal; }
.au-figures { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 22px 48px; align-items: start; }
.au-figures.alone { grid-template-columns: minmax(0, 1fr); }
.au-credits { display: grid; gap: 12px; }
.au-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; }
.hero { font: 700 var(--fs-3xl)/1.1 var(--display); letter-spacing: -0.03em; font-variant-numeric: proportional-nums; }
.au-gpa { display: grid; gap: 4px; }
.au-gpa .au-line { gap: 2px; }
.au-conditions { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 22px; padding-top: 18px; border-top: 1px solid var(--line); }
.au-conditions h3 { font-size: var(--fs-md); }
.au-conditions ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; font-size: var(--fs-md); color: var(--ink-2); }
.au-conditions li { display: flex; gap: 8px; align-items: baseline; overflow-wrap: anywhere; }
.tick { color: var(--ok); flex: none; }
.au-basis summary { display: inline-flex; align-items: center; gap: 4px; list-style: none; cursor: pointer; font-size: var(--fs-md); font-weight: 600; color: var(--ink-2); border-radius: var(--r-xs); }
.au-basis summary::-webkit-details-marker { display: none; }
.au-basis .chev { transition: transform var(--dur-small) var(--ease-move); }
.au-basis[open] .chev { transform: rotate(90deg); }
.au-basis dl { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px 22px; margin: 12px 0 0; font-size: var(--fs-md); }
.au-basis dt { color: var(--ink-2); overflow-wrap: anywhere; }
.au-basis dd { margin: 0; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.au-groups { gap: 4px; }
.au-block { border-radius: var(--r-sm); box-shadow: inset 0 0 0 1px var(--line); }
.au-together { scroll-margin-top: 16px; }
.au-together .row-name { font-size: var(--fs-md); font-weight: 400; color: var(--ink-2); }
.au-progress { display: grid; grid-template-columns: minmax(0, 1fr) 128px; align-items: center; gap: 12px; }
.state { display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); line-height: 1.3; color: var(--ink-2); }
.au-terms td { font-variant-numeric: tabular-nums; }
.mark { display: inline-flex; margin-right: 8px; vertical-align: middle; color: var(--ink-3); }
.mark.warn, .au-violations .icon { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.au-violations { list-style: none; margin: 0; padding: 12px var(--inset) 0; display: grid; gap: 8px; font-size: var(--fs-md); }
.au-violations li { display: grid; grid-template-columns: 18px minmax(0, 1fr); align-items: center; gap: 8px; }
@media (min-width: 681px) {
  .au-terms :is(th, td):first-child { padding-left: 22px; }
  .au-terms :is(th, td):last-child { padding-right: 22px; }
}
.au-route { padding: 8px var(--inset) 0; }
.au-route:last-child { padding-bottom: 16px; }
.au-list { list-style: none; margin: 8px 0 0; padding: 0; font-size: var(--fs-md); }
.au-list > li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 0; overflow-wrap: anywhere; }
.outside > li { display: grid; grid-template-columns: minmax(0, 1fr) 92px 88px; }
.au-list > li + li { border-top: 1px solid var(--line); }
@media (max-width: 680px) {
  .au-figures { grid-template-columns: minmax(0, 1fr); }
  .au-basis dl { grid-template-columns: minmax(0, 1fr); gap: 0; }
  .au-basis dd { margin-bottom: 12px; font-weight: 600; }
  .au-terms thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .au-terms, .au-terms tbody { display: block; }
  .au-terms tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; padding: 12px 16px; border-top: 1px solid var(--line); }
  .au-terms tbody tr:first-child { border-top: 0; }
  .au-terms td { display: block; padding: 0; border: 0; text-align: left; min-width: 0; }
  .au-terms td[data-label]::before { content: attr(data-label) ' '; color: var(--ink-2); font-size: var(--fs-sm); }
  .au-terms td.au-term-name { grid-column: 1 / -1; }
}
.audit-page .page-head > div:first-child { flex: 1 1 360px; }
@media print {
  .au-conditions { gap: 10px; padding-top: 10px; }
  .au-conditions ul { gap: 0; }
  .au-term-name b { white-space: nowrap; }
}
</style>
