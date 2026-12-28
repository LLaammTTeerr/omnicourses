<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import GroupGlyph from '../components/GroupGlyph.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import { fetchCourse, type CourseStanding, type CurriculumCourse, type StudyTerm } from '../curriculum/api.js';
import { courseName, localGroupName } from '../curriculum/present.js';
import { focusOnceRendered } from '../focus.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termName } from '../terms.js';
import CourseLinks from './CourseLinks.vue';
import { EXPLORER_MESSAGES } from './messages.js';
import StandingChip from './StandingChip.vue';

const props = defineProps<{
  course: CurriculumCourse | null;
  cohortYear: number | null;
  group: GroupId | null;
  curriculumCode: string | null;
  standing: CourseStanding | null;
  unlocks: readonly CurriculumCourse[];
  courseOf: (code: string) => CurriculumCourse | null;
  schoolTextOf: (groupId: string) => string | null;
}>();
const emit = defineEmits<{ close: []; open: [code: string] }>();

const locale = useLocale();
const m = useMessages(EXPLORER_MESSAGES);
const body = ref<HTMLElement | null>(null);

const detail = useAsyncLoad(
  'the course',
  async () => (props.course ? fetchCourse(props.course.code) : null),
  () => props.course?.code,
  { oldData: 'dropped with its key' },
);
const memberships = computed(() => (detail.data.value?.memberships ?? []).filter((membership) => membership.curriculumCode === props.curriculumCode));

const linked = (codes: readonly string[]) => codes.map((code) => ({ code, course: props.courseOf(code) }));
const missing = computed(() => props.standing?.missingPrerequisites ?? []);
const otherPrerequisites = computed(() => props.course?.prerequisites?.filter((code) => !missing.value.includes(code)) ?? []);
const showsPrerequisites = computed(() => missing.value.length === 0 || otherPrerequisites.value.length > 0);
const termOfStudy = (cohortYear: number, at: StudyTerm) => ({ year: cohortYear + at.yearOfStudy - 1, number: at.number });
const registrationLines = computed(() => {
  const rule = props.course?.registrationRule;
  if (!rule || props.cohortYear === null) return [];
  const { earliest, creditMinimum, directlyAfter } = rule;
  return [
    ...(earliest ? [m.value.earliestTerm(termName(termOfStudy(props.cohortYear, earliest), locale.lang))] : []),
    ...(creditMinimum ? [m.value.creditMinimum(creditMinimum.credits, termName(creditMinimum.from, locale.lang))] : []),
    ...(directlyAfter ? [m.value.directlyAfter(directlyAfter)] : []),
  ];
});

const name = computed(() => (props.course ? courseName(props.course, locale.lang) : ''));
const other = computed(() => (props.course ? (locale.lang === 'en' ? props.course.nameVi : props.course.nameEn) : null));
const periods = computed(() => {
  const course = props.course;
  if (!course) return [];
  const kinds = m.value.periodKinds;
  const all: [string, number | null][] = [
    [kinds.theory, course.theoryPeriods],
    [kinds.lab, course.labPeriods],
    [kinds.exercise, course.exercisePeriods],
    [kinds.project, course.projectPeriods],
  ];
  return all.filter((entry): entry is [string, number] => entry[1] !== null && entry[1] > 0);
});

function follow(code: string): void {
  emit('open', code);
  void focusOnceRendered(body);
}
</script>

<template>
  <ModalDialog variant="drawer" :open="course !== null" labelledby="course-title" :title="name" @close="emit('close')">
    <template v-if="group" #lead><GroupGlyph :group="group" /></template>
    <template v-if="other" #subtitle>{{ other }}</template>
    <div v-if="course" ref="body" class="course-body" tabindex="-1">
      <div class="facts">
        <span :class="['code', group ? ['c', groupClass(group)] : '']">{{ course.code }}</span>
        <span class="b">{{ m.credits(course.credits) }}</span>
        <StandingChip v-if="standing?.transcriptStatus" :standing="standing.transcriptStatus" data-test="transcript-note" />
        <StandingChip v-if="standing?.readiness === 'available'" standing="available" data-test="readiness-note" />
      </div>
      <div v-if="standing?.readiness === 'locked'" class="callout warn" data-test="readiness-note">
        <Icon name="lock" />
        <div class="missing">
          <b>{{ m.standings.locked }}</b>
          <template v-if="missing.length">
            <span>{{ `${m.needsFirst} ` }}</span>
            <CourseLinks :courses="linked(missing)" @open="follow" />
          </template>
        </div>
      </div>
      <dl class="kv">
        <template v-if="showsPrerequisites">
          <dt>{{ m.prerequisites }}</dt>
          <dd data-test="no-prerequisites">
            <CourseLinks v-if="otherPrerequisites.length" :courses="linked(otherPrerequisites)" @open="follow" />
            <template v-else>{{ course.prerequisites === null ? m.notRecorded : m.noPrerequisite }}</template>
          </dd>
        </template>
        <template v-if="registrationLines.length">
          <dt>{{ m.conditions }}</dt>
          <dd data-test="registration-note">
            <ul class="memberships">
              <li v-for="line in registrationLines" :key="line">{{ line }}</li>
            </ul>
          </dd>
        </template>
        <template v-if="unlocks.length">
          <dt>{{ m.unlocks }}</dt>
          <dd data-test="unlocks"><CourseLinks :courses="unlocks.map((item) => ({ code: item.code, course: item }))" @open="follow" /></dd>
        </template>
        <dt>{{ m.offeredIn }}</dt>
        <dd data-test="offering-terms">{{ course.offeringTerms === null ? m.notRecorded : m.terms(course.offeringTerms) }}</dd>
        <template v-if="periods.length">
          <dt>{{ m.periods }}</dt>
          <dd>{{ periods.map(([kind, n]) => `${kind} ${n}`).join(' · ') }}</dd>
        </template>
        <dt>{{ m.memberships }}</dt>
        <dd data-test="memberships">
          <LoadSwap :status="detail.status.value" :failed-text="m.membershipsFailed" @retry="detail.reload">
            <template #skeleton><Skeleton shape="text" width="70%" /></template>
            <ul class="memberships">
              <li v-for="membership in memberships" :key="membership.requirementGroupId">
                {{ localGroupName({ name: membership.requirementGroupName, nameEn: membership.requirementGroupNameEn }, locale.lang) }}
                <p v-if="schoolTextOf(membership.requirementGroupId)" class="school-text" data-test="official-rule">{{ schoolTextOf(membership.requirementGroupId) }}</p>
              </li>
            </ul>
          </LoadSwap>
        </dd>
      </dl>
      <div class="acts">
        <RouterLink class="btn" :to="{ name: 'plans' }" data-test="open-planner" @click="emit('close')">
          <Icon name="columns" size="sm" />{{ m.openPlans }}
        </RouterLink>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.course-body { display: grid; gap: 22px; min-width: 0; }
.course-body:focus { outline: none; }
.facts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.missing { display: grid; gap: 6px; min-width: 0; }
.kv { margin: 0; display: grid; grid-template-columns: 120px minmax(0, 1fr); gap: 16px; font-size: var(--fs-md); }
.kv dt { color: var(--ink-3); }
.kv dd { margin: 0; min-width: 0; }
.school-text { margin: 4px 0 0; font-size: var(--fs-sm); line-height: 1.5; color: var(--ink-2); }
.memberships { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
</style>
