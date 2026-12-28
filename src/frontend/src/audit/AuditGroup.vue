<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { courseName, localGroupName } from '../curriculum/present.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { CourseCoverage, DegreeAudit } from './api.js';
import CourseOutcome from './CourseOutcome.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { coursesOf, groupName, pendingNote, withoutOwnCondition, type ShownGroup } from './present.js';

const props = defineProps<{ audit: DegreeAudit; shown: ShownGroup; open: boolean }>();
const emit = defineEmits<{ toggle: []; course: [course: CourseCoverage] }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const bodyId = useId();

const group = computed(() => props.shown.group);
const name = computed(() => localGroupName(group.value, locale.lang));
const earned = computed(() => group.value.passedCredits + group.value.overflowInCredits);
const lists = computed(() => coursesOf(group.value));
const showsAll = ref(false);
const bar = computed<BarSegment[]>(() => [
  { key: 'passed', value: earned.value, tone: props.shown.colour },
  { key: 'in-progress', value: group.value.inProgressCredits, tone: 'planned' },
]);
const pending = computed(() => pendingNote(group.value, m.value));
const overflow = computed(() =>
  [
    group.value.overflowInCredits ? m.value.overflowIn(group.value.overflowInCredits) : null,
    group.value.overflowOutCredits ? m.value.overflowOut(group.value.overflowOutCredits, groupName(props.audit, group.value.overflowToGroupId, locale.lang)) : null,
  ].filter((line) => line !== null),
);
</script>

<template>
  <section :id="`group-${group.id}`" :class="['au-group', groupClass(shown.colour)]" :aria-labelledby="`au-group-${group.id}`" data-test="group" :data-group="group.id">
    <div class="au-head">
      <GroupGlyph :group="shown.colour" size="sm" />
      <h3 :id="`au-group-${group.id}`"><button type="button" :aria-expanded="open" :aria-controls="bodyId" @click="emit('toggle')">{{ name }}</button></h3>
      <ProgressBar v-if="group.requiredCredits !== null" class="bar" :label="name" :max="group.requiredCredits" :value="earned" :segments="bar" amount="none" />
      <span class="amount" data-test="group-amount">{{ m.creditsOf(earned, group.requiredCredits) }}</span>
      <span v-if="!withoutOwnCondition(audit, group)" class="state" data-test="group-state">
        <template v-if="group.met"><Icon name="check" size="sm" class="tick" />{{ m.met }}</template>
        <span v-else-if="pending" data-test="missing">{{ pending }}</span>
      </span>
      <Icon name="down" size="sm" :class="['chev', { up: open }]" />
    </div>
    <div :id="bodyId" :class="['collapse', { open }]">
      <div>
        <p v-for="line in overflow" :key="line" class="overflow small t2">{{ line }}</p>
        <template v-for="(courses, part) in lists" :key="part">
          <div v-if="courses.length" :class="['collapse', { open: part === 'open' || showsAll }]">
            <ul>
              <li v-for="course in courses" :key="course.code" :data-test="`course-${course.code}`">
                <button type="button" class="course" @click="emit('course', course)">
                  <span class="name">{{ courseName(course, locale.lang) }}</span>
                  <span class="code">{{ course.code }}</span>
                  <span class="cr"><template v-if="course.countsTowardTotal">{{ m.creditsShort(course.credits) }}</template><span v-else class="chip">{{ m.notInTotal(audit.credits.totalRequired) }}</span></span>
                  <CourseOutcome class="result" :status="course.status" :result="course.result" :grade="course.grade" quiet-not-taken />
                  <Icon name="chev" size="sm" class="go" />
                </button>
              </li>
            </ul>
          </div>
        </template>
        <button v-if="lists.rest.length" type="button" class="btn sm more" data-test="show-all" :aria-expanded="showsAll" @click="showsAll = !showsAll">
          {{ showsAll ? m.showFewer : m.showAll(group.courses.length) }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.au-group { scroll-margin-top: 16px; }
.au-head { position: relative; display: grid; grid-template-columns: 26px minmax(0, 1fr) minmax(120px, 0.8fr) 120px 130px 18px; align-items: center; gap: 16px; padding: 12px; border-radius: var(--r-sm); transition: background var(--dur-small) var(--ease-out); }
.au-head > .glyph { grid-column: 1; }
h3 { grid-column: 2; min-width: 0; font-size: var(--fs-body); }
h3 button { font: inherit; color: inherit; text-align: left; background: none; border: 0; padding: 0; cursor: pointer; overflow-wrap: anywhere; }
h3 button::after { content: ''; position: absolute; inset: 0; border-radius: var(--r-sm); }
h3 button:focus-visible { outline: none; }
h3 button:focus-visible::after { outline: 2px solid var(--info); outline-offset: -2px; }
@media (hover: hover) { .au-head:hover, .course:hover { background: var(--surface-2); } }
.bar { grid-column: 3; }
.amount { grid-column: 4; text-align: right; font-size: var(--fs-md); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.state { grid-column: 5; display: inline-flex; align-items: center; gap: 8px; font-size: var(--fs-md); color: var(--ink-2); }
.tick { color: var(--ok); }
.chev { grid-column: 6; color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.chev.up { transform: rotate(180deg); }
.overflow { padding: 4px 12px 8px 54px; }
ul { list-style: none; margin: 0; padding: 0; }
li { border-top: 1px solid var(--line); }
.course { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) 100px 150px 150px 18px; align-items: center; gap: 16px; padding: 12px 12px 12px 54px; border: 0; background: none; color: inherit; font: inherit; font-size: var(--fs-md); text-align: left; cursor: pointer; transition: background var(--dur-small) var(--ease-out); }
.course:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.name { min-width: 0; overflow-wrap: anywhere; }
.course .code { justify-self: start; }
.cr { text-align: right; color: var(--ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.result { justify-self: end; }
.go { color: var(--ink-3); }
.more { margin: 8px 0 12px 54px; }
@media (max-width: 1000px) {
  .au-head { grid-template-columns: 26px minmax(0, 1fr) auto 18px; gap: 8px 12px; }
  .amount { grid-column: 3; grid-row: 1; }
  .chev { grid-column: 4; grid-row: 1; }
  .bar { grid-column: 2; grid-row: 2; }
  .state { grid-column: 3 / -1; grid-row: 2; justify-self: end; }
}
@media (max-width: 680px) {
  .course { grid-template-columns: minmax(0, 1fr) auto 18px; gap: 4px 12px; padding: 12px; }
  .course .name { grid-column: 1; }
  .course .result { grid-column: 2; grid-row: 1 / span 2; }
  .course .code { grid-column: 1; }
  .course .cr { grid-column: 1; justify-self: start; }
  .course .go { grid-column: 3; grid-row: 1 / span 2; }
  .overflow { padding-left: 12px; }
  .more { margin-left: 12px; }
}
</style>
