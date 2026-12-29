<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import CountUp from '../components/CountUp.vue';
import EmptyState from '../components/EmptyState.vue';
import PrintButton from '../components/PrintButton.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { matches } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import type { CombinedMinimumCoverage, CourseCoverage, DegreeAudit, GroupCoverage, UnmatchedCourse } from './api.js';
import AuditBasis from './AuditBasis.vue';
import AuditCourseDrawer from './AuditCourseDrawer.vue';
import AuditCoverage from './AuditCoverage.vue';
import AuditGate from './AuditGate.vue';
import AuditGroup from './AuditGroup.vue';
import AuditTerms from './AuditTerms.vue';
import CourseOutcome from './CourseOutcome.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { conditionLabel, coursesOf, formatAverage, groupBlocks, groupName, isFound, passedByGroup, pendingNote, unfinishedOptions, useAudit, withoutOwnRow } from './present.js';

const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);
const retry = runThenFocus(reload, heading);
usePageTitle(() => m.value.auditTitle);

const blocks = computed(() => (audit.value ? groupBlocks(audit.value) : []));
const hasTranscript = computed(() => (audit.value?.terms.length ?? 0) > 0);
const toggled = ref(new Map<string, boolean>());
const isOpenAtRest = (group: GroupCoverage): boolean => toggled.value.get(group.id) ?? (hasTranscript.value && !(group.met && group.requiredCredits !== null) && (coursesOf(group).open.length > 0 || unfinishedOptions(group, locale.lang) !== null));

const query = ref('');
const searching = computed(() => query.value.trim() !== '');
const closedWhileSearching = ref(new Set<string>());
watch(query, () => closedWhileSearching.value.clear());
const hasMatch = (group: GroupCoverage): boolean => group.courses.some((course) => isFound(query.value, course));
const outsideMatch = (course: UnmatchedCourse): boolean => matches(query.value, course.code, course.name);
const emptySearch = computed(() => {
  if (!searching.value || audit.value?.groups.some(hasMatch)) return null;
  return audit.value?.unmatchedCourses.some(outsideMatch) ? m.value.foundOutsideOnly : m.value.gradesNoResults;
});

const isOpen = (group: GroupCoverage): boolean => (searching.value ? !closedWhileSearching.value.has(group.id) : isOpenAtRest(group));
function toggle(group: GroupCoverage): void {
  if (!searching.value) toggled.value.set(group.id, !isOpen(group));
  else if (!closedWhileSearching.value.delete(group.id)) closedWhileSearching.value.add(group.id);
}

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
  const { unmet, met } = a.graduation;
  return { unmet: withoutOwnRow(a, unmet), met: withoutOwnRow(a, met) };
});
const IN_PROGRESS_PART = 'in-progress';
const hoveredPart = ref<string | null>(null);
const litGroup = computed(() => (hoveredPart.value === IN_PROGRESS_PART ? null : hoveredPart.value));
const creditParts = (audit: DegreeAudit): BarSegment[] => [
  ...passedByGroup(audit).map((part) => ({ ...part, text: `${groupName(audit, part.key, locale.lang) ?? m.value.creditsTitle} · ${m.value.creditsShort(part.value)}` })),
  { key: IN_PROGRESS_PART, value: audit.credits.inProgressTowardTotal, tone: 'planned', text: m.value.inProgress(audit.credits.inProgressTowardTotal) },
];
const togetherBar = (combined: CombinedMinimumCoverage): BarSegment[] => [
  { key: 'passed', value: combined.credits, tone: 'neutral' },
  { key: 'in-progress', value: combined.inProgressCredits, tone: 'planned' },
];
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
            <div class="au-title-start"><h2 id="au-graduation-title">{{ m.graduation }}</h2><AuditBasis :audit="a" /></div>
            <span :class="['chip', a.graduation.status === 'done' ? 'ok' : undefined]" data-test="graduation-status">{{ a.graduation.status === 'done' ? m.graduationDone : m.graduationNotYet }}</span>
          </div>
          <div :class="['au-figures', { alone: a.gpa.accumulatedAverage === null }]">
            <div class="au-credits" data-test="credits">
              <div class="au-line">
                <b class="hero" data-test="credits-toward-total"><CountUp :value="a.credits.towardTotal" :format="(value: number) => m.creditsOf(Math.round(value), a.credits.totalRequired)" /></b>
                <span v-if="a.credits.remaining !== null" class="t2" data-test="credits-remaining"><CountUp :value="a.credits.remaining" :format="(value: number) => m.remaining(Math.round(value))" /></span>
              </div>
              <ProgressBar
                v-if="a.credits.totalRequired !== null"
                size="large"
                :label="m.creditsTitle"
                :max="a.credits.totalRequired"
                :value="a.credits.towardTotal"
                :segments="creditParts(a)"
                amount="none"
                @part="hoveredPart = $event"
              />
              <span v-if="a.credits.inProgressTowardTotal" class="small t2" data-test="credits-in-progress"><CountUp :value="a.credits.inProgressTowardTotal" :format="(value: number) => m.inProgress(Math.round(value))" /></span>
            </div>
            <div v-if="a.gpa.accumulatedAverage !== null" class="au-gpa" data-test="gpa">
              <span class="small t2">{{ m.cumulativeGpa }}</span>
              <span class="au-line"><b class="hero" data-test="gpa-accumulated-average"><CountUp :value="a.gpa.accumulatedAverage" :format="average" /></b><span class="t3">{{ m.outOfTen }}</span></span>
              <span v-if="a.gpa.classification" class="small" data-test="gpa-classification">{{ m.classifications[a.gpa.classification] }}</span>
            </div>
          </div>

          <div v-if="conditions?.unmet.length || conditions?.met.length" class="au-conditions">
            <div v-if="conditions.unmet.length" data-test="conditions-unmet">
              <h3>{{ m.unmetTitle }}</h3>
              <ul><li v-for="c in conditions.unmet" :key="c.id">{{ conditionLabel(a, c, m, locale.lang) }}</li></ul>
            </div>
            <div v-if="conditions.met.length" data-test="conditions-met">
              <h3>{{ m.met }}</h3>
              <ul><li v-for="c in conditions.met" :key="c.id"><Icon name="check" size="sm" class="tick" />{{ conditionLabel(a, c, m, locale.lang) }}</li></ul>
            </div>
          </div>
          <div class="print-only au-printed" data-test="basis-print"><AuditCoverage :audit="a" /></div>
        </section>

        <section class="card flush" aria-labelledby="au-groups-title">
          <div class="card-head"><h2 id="au-groups-title">{{ m.groupsTitle }}</h2></div>
          <div class="au-search no-print"><span class="search-field"><Icon name="search" size="sm" /><input v-model="query" type="search" class="input" autocomplete="off" :aria-label="m.gradesSearch" :placeholder="m.gradesSearch" data-test="audit-search" /></span></div>
          <StatusRegion class="no-print"><EmptyState v-if="emptySearch" icon="search" :title="emptySearch" data-test="audit-search-empty" /></StatusRegion>
          <div class="card-rows au-groups">
            <div v-for="block in blocks" :key="block.key" :class="{ 'au-block': block.combined.length, 'print-only': searching && !block.groups.some(({ group }) => hasMatch(group)) }">
              <AuditGroup v-for="shown in block.groups" :key="shown.group.id" :audit="a" :shown="shown" :query="query" :class="{ 'print-only': searching && !hasMatch(shown.group), lit: litGroup === shown.group.id, dim: litGroup !== null && litGroup !== shown.group.id }" :open="isOpen(shown.group)" @toggle="toggle(shown.group)" @course="drawer = { course: $event, colour: shown.colour }" />
              <div v-for="combined in block.combined" :id="`combined-${combined.id}`" :key="combined.id" :class="['figure-row au-together', { 'print-only': searching }]" data-test="combined">
                <span class="row-name">{{ m.together }}</span>
                <div class="row-bar au-progress">
                  <ProgressBar :label="m.together" :max="combined.creditsMin" :value="combined.credits" :segments="togetherBar(combined)" amount="none" />
                  <span class="state"><template v-if="combined.met"><Icon name="check" size="sm" class="tick" />{{ m.met }}</template><template v-else>{{ pendingNote(combined, m) }}</template></span>
                </div>
                <span class="figure"><b><CountUp :value="combined.credits" /></b><span>/{{ combined.creditsMin }}</span></span>
              </div>
            </div>
          </div>
        </section>

        <AuditTerms v-if="a.terms.length" :terms="a.terms" />

        <section v-if="a.unmatchedCourses.length" :class="['card', { 'print-only': !a.unmatchedCourses.some(outsideMatch) }]" aria-labelledby="au-unmatched-title" data-test="unmatched">
          <h2 id="au-unmatched-title">{{ m.unmatchedTitle }}</h2>
          <ul class="au-list outside">
            <li v-for="course in a.unmatchedCourses" :key="course.code" :class="{ 'print-only': !outsideMatch(course) }">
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
.au-title-start { display: flex; align-items: center; gap: 4px; }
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
.au-printed { display: grid; gap: 16px; padding-top: 10px; border-top: 1px solid var(--line); }
.tick { color: var(--ok); flex: none; }
.au-search { padding: 6px var(--inset) 12px; }
.au-groups { gap: 4px; --row-lead: 14px; }
.au-block { border-radius: var(--r-sm); box-shadow: inset 0 0 0 1px var(--line); }
.au-together { scroll-margin-top: 16px; }
.au-together .row-name { font-size: var(--fs-md); font-weight: 400; color: var(--ink-2); }
.au-progress { display: grid; grid-template-columns: minmax(0, 1fr) 128px; align-items: center; gap: 12px; }
.state { display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); line-height: 1.3; color: var(--ink-2); }
.au-list { list-style: none; margin: 8px 0 0; padding: 0; font-size: var(--fs-md); }
.au-list > li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 0; overflow-wrap: anywhere; }
.outside > li { display: grid; grid-template-columns: minmax(0, 1fr) 92px 88px; }
.au-list > li + li { border-top: 1px solid var(--line); }
@media (max-width: 760px) { .au-progress { grid-template-columns: minmax(0, 1fr); gap: 4px; } }
@media (max-width: 680px) {
  .au-figures { grid-template-columns: minmax(0, 1fr); }
}
.audit-page .page-head > div:first-child { flex: 1 1 360px; }
@media print {
  .au-conditions { gap: 10px; padding-top: 10px; }
  .au-conditions ul { gap: 0; }
}
.lit, .dim { transition: opacity var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out); }
.lit { box-shadow: 0 0 0 2px var(--info); }
.dim { opacity: 0.45; }
</style>
