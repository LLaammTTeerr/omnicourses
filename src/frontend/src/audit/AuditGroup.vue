<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import CountUp from '../components/CountUp.vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { courseName, localGroupName } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { CourseCoverage, CourseStatus, DegreeAudit } from './api.js';
import CourseOutcome from './CourseOutcome.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { codeLook, coursesOf, groupName, isFound, pendingNote, unfinishedOptions, withoutOwnCondition, type ShownGroup } from './present.js';

const props = defineProps<{ audit: DegreeAudit; shown: ShownGroup; open: boolean; query: string }>();
const emit = defineEmits<{ toggle: []; course: [course: CourseCoverage] }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const bodyId = useId();

const group = computed(() => props.shown.group);
const name = computed(() => localGroupName(group.value, locale.lang));
const earned = computed(() => group.value.passedCredits + group.value.overflowInCredits);
const lists = computed(() => coursesOf(group.value));
const showsAll = ref(false);
const searching = computed(() => props.query.trim() !== '');
const found = (course: CourseCoverage): boolean => isFound(props.query, course);
const bar = computed<BarSegment[]>(() => [
  { key: 'passed', value: earned.value, tone: props.shown.colour },
  { key: 'in-progress', value: group.value.inProgressCredits, tone: 'planned' },
]);
const pending = computed(() => pendingNote(group.value, m.value));
const options = computed(() => unfinishedOptions(group.value, locale.lang));

interface Band {
  status: CourseStatus;
  credits: number | null;
  courses: CourseCoverage[];
  extra: boolean;
}
const CREDITS_OF_BAND: Partial<Record<CourseStatus, () => number>> = { passed: () => earned.value, in_progress: () => group.value.inProgressCredits };
const bandsOf = (courses: readonly CourseCoverage[], extra: boolean): Band[] =>
  [...new Set(courses.map(({ status }) => status))].map((status) => ({ status, extra, credits: CREDITS_OF_BAND[status]?.() ?? null, courses: courses.filter((course) => course.status === status) }));
const bands = computed(() => [...bandsOf(lists.value.open, false), ...bandsOf(lists.value.rest, true)]);
const isListed = ({ extra }: Band): boolean => !extra || showsAll.value || searching.value;
const shownBands = computed(() => bands.value.filter(isListed).length);
const overflow = computed(() =>
  [
    group.value.overflowInCredits ? m.value.overflowIn(group.value.overflowInCredits) : null,
    group.value.overflowOutCredits ? m.value.overflowOut(group.value.overflowOutCredits, groupName(props.audit, group.value.overflowToGroupId, locale.lang)) : null,
  ].filter((line) => line !== null),
);
</script>

<template>
  <section :id="`group-${group.id}`" :class="['au-group', groupClass(shown.colour)]" :aria-labelledby="`au-group-${group.id}`" data-test="group" :data-group="group.id">
    <div class="figure-row au-head">
      <GroupGlyph class="row-lead" :group="shown.colour" size="sm" />
      <h3 :id="`au-group-${group.id}`" class="row-name"><button type="button" :aria-expanded="open" :aria-controls="bodyId" @click="emit('toggle')">{{ name }}</button></h3>
      <div class="row-bar au-progress">
        <ProgressBar v-if="group.requiredCredits !== null" class="bar" :label="name" :max="group.requiredCredits" :value="earned" :segments="bar" amount="none" />
        <span v-if="!withoutOwnCondition(audit, group)" class="state" data-test="group-state">
          <template v-if="group.met"><Icon name="check" size="sm" class="tick" />{{ m.met }}</template>
          <span v-else-if="pending" data-test="missing">{{ pending }}</span>
        </span>
      </div>
      <span class="figure" data-test="group-amount"><b><CountUp :value="earned" /></b><span v-if="group.requiredCredits === null" class="unit">{{ ` ${m.creditUnit(earned)}` }}</span><span v-else>/{{ group.requiredCredits }}</span></span>
      <Icon name="down" size="sm" :class="['row-chevron', { up: open }]" />
    </div>
    <div :id="bodyId" :class="['collapse', { open }]">
      <div>
        <p v-if="options" :class="['au-options', { 'print-only': searching }]" data-test="options">{{ options }}.</p>
        <div class="table-panel au-panel">
          <table class="panel-table code-under-name">
            <thead v-show="shownBands">
              <tr>
                <th scope="col">{{ m.course }}</th>
                <th scope="col" class="code-cell">{{ m.code }}</th>
                <th scope="col" class="num num-cell">{{ m.credits }}</th>
                <th scope="col" class="num result-cell">{{ m.status }}</th>
              </tr>
            </thead>
            <tbody v-for="band in bands" v-show="isListed(band)" :key="`${band.extra}-${band.status}`" :class="{ 'print-only': !band.courses.some(found) }" data-test="band">
              <tr class="band">
                <th scope="rowgroup" colspan="2"><span :class="['icon-label', { bad: band.status === 'failed' }]"><Icon v-if="band.status === 'failed'" name="x" size="sm" /><i v-else :class="['band-mark', codeLook(band.status)]"></i>{{ m.statuses[band.status] }}</span></th>
                <td class="num"><span :class="{ 'print-only': searching }">{{ band.credits }}</span></td>
                <td></td>
              </tr>
              <tr v-for="course in band.courses" :key="course.code" :class="['course', { 'print-only': !found(course) }]" :data-test="`course-${course.code}`" @click="emit('course', course)">
                <th scope="row"><button type="button" class="name" @click.stop="emit('course', course)">{{ courseName(course, locale.lang) }}</button><span v-if="!course.countsTowardTotal" class="excluded small t2">{{ m.notInTotal(audit.credits.totalRequired) }}</span></th>
                <td class="code-cell"><span :class="['code', 'c', groupClass(shown.colour), codeLook(course.status)]">{{ course.code }}</span></td>
                <td class="num cr">{{ course.credits }}</td>
                <td class="num"><CourseOutcome class="result" :status="course.status" :result="course.result" :grade="course.grade" quiet-not-taken /></td>
              </tr>
            </tbody>
          </table>
          <div v-if="overflow.length || lists.rest.length" :class="['panel-foot', { 'print-only': searching }]">
            <button v-if="lists.rest.length" type="button" class="btn sm" data-test="show-all" :aria-expanded="showsAll" @click="showsAll = !showsAll">{{ showsAll ? m.showFewer : m.showAll(group.courses.length) }}</button>
            <span v-for="line in overflow" :key="line" class="small t2">{{ line }}</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.au-group { scroll-margin-top: 16px; }
.au-head { position: relative; min-height: 44px; padding-block: 4px; border-radius: var(--r-sm); transition: background-color var(--dur-small) var(--ease-out); }
h3 { font-size: var(--fs-body); }
h3 button { font: inherit; color: inherit; text-align: left; background: none; border: 0; padding: 0; cursor: pointer; overflow-wrap: anywhere; }
h3 button::after { content: ''; position: absolute; inset: 0; border-radius: var(--r-sm); }
h3 button:focus-visible { outline: none; }
h3 button:focus-visible::after { outline: 2px solid var(--info); outline-offset: -2px; }
@media (hover: hover) { .au-head:hover { background: var(--surface-2); } }
.au-progress { display: grid; grid-template-columns: minmax(0, 1fr) 128px; align-items: center; gap: 12px; }
.state { grid-column: 2; display: flex; align-items: center; gap: 8px; font-size: var(--fs-sm); line-height: 1.3; color: var(--ink-2); }
.tick { color: var(--ok); }
.up { transform: rotate(180deg); }
.au-options { margin: 4px var(--row-pad) 8px; font-size: var(--fs-md); color: var(--ink-2); overflow-wrap: anywhere; }
.au-panel { margin: 0 0 4px; }
.bad { color: var(--bad-text); }
.result-cell { width: 7rem; }
.course { cursor: pointer; }
.name { padding: 0; border: 0; background: none; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.excluded { margin-left: 8px; }
@media (max-width: 760px) {
  .au-progress { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .state { grid-column: 1; }
  .au-options { margin-inline: 4px; }
  .result-cell { width: 5.25rem; }
  .code-under-name { --result-col: 5.25rem; }
}
</style>
