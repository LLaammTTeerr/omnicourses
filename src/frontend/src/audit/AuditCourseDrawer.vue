<script setup lang="ts">
import { computed } from 'vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import ModalDialog from '../components/ModalDialog.vue';
import { courseName } from '../curriculum/present.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { termKey, termName } from '../terms.js';
import type { CourseCoverage, DegreeAudit } from './api.js';
import CourseOutcome from './CourseOutcome.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { groupName } from './present.js';

const props = defineProps<{ audit: DegreeAudit; shown: { course: CourseCoverage; colour: GroupId } | null }>();
const emit = defineEmits<{ close: [] }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);

const course = computed(() => props.shown?.course ?? null);
const countedIn = computed(() => groupName(props.audit, course.value?.countedInGroupId ?? null, locale.lang));
const attempts = computed(() => props.audit.terms.flatMap(({ term, attempts: taken }) => taken.filter((attempt) => attempt.code === course.value?.code).map((attempt) => ({ term, attempt }))));
</script>

<template>
  <ModalDialog variant="drawer" :open="course !== null" labelledby="au-course-title" :title="course ? courseName(course, locale.lang) : ''" @close="emit('close')">
    <template v-if="shown" #lead><GroupGlyph class="head-dot" :group="shown.colour" /></template>
    <template v-if="course" #subtitle><span class="code">{{ course.code }}</span></template>
    <div v-if="course" class="detail" data-test="course-detail">
      <dl>
        <dt>{{ m.status }}</dt><dd><CourseOutcome :status="course.status" :result="course.result" :grade="course.grade" /></dd>
        <template v-if="countedIn"><dt>{{ m.statuses.counted_in_other_group }}</dt><dd>{{ countedIn }}</dd></template>
        <dt>{{ m.credits }}</dt><dd>{{ course.credits }}</dd>
        <dt>{{ m.countsTotal }}</dt><dd data-test="counts-total">{{ course.countsTowardTotal ? m.yes : m.no }}</dd>
        <dt>{{ m.countsGpa }}</dt><dd data-test="counts-gpa">{{ course.countsTowardGpa ? m.yes : m.no }}</dd>
      </dl>
      <section v-if="attempts.length" aria-labelledby="au-attempts-title">
        <h3 id="au-attempts-title">{{ m.attempts }}</h3>
        <ul>
          <li v-for="({ term, attempt }, i) in attempts" :key="`${termKey(term)}-${i}`" data-test="course-attempt">
            <span>{{ termName(term, locale.lang) }}</span>
            <CourseOutcome :status="attempt.inProgress ? 'in_progress' : attempt.passed ? 'passed' : 'failed'" :result="attempt.result" :grade="attempt.grade" />
          </li>
        </ul>
      </section>
    </div>
  </ModalDialog>
</template>

<style scoped>
.head-dot { flex: none; margin-top: calc(4px + (var(--fs-xl) * 1.25 - 14px) / 2); }
.detail { display: grid; gap: 22px; }
dl { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px 22px; margin: 0; font-size: var(--fs-md); align-items: center; }
dt { color: var(--ink-2); }
dd { margin: 0; justify-self: end; text-align: right; font-weight: 600; overflow-wrap: anywhere; }
ul { list-style: none; margin: 8px 0 0; padding: 0; }
li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 0; font-size: var(--fs-md); }
li + li { border-top: 1px solid var(--line); }
</style>
