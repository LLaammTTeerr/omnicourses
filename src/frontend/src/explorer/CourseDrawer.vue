<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import { fetchAudit } from '../audit/api.js';
import CourseOutcome from '../audit/CourseOutcome.vue';
import { readyAudit } from '../audit/present.js';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import { fetchCourse, type CourseMembership, type CourseStanding, type CurriculumCourse, type StudyTerm } from '../curriculum/api.js';
import { courseName, groupColour, localGroupName } from '../curriculum/present.js';
import { focusOnceRendered } from '../focus.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { TERM_NUMBERS, termName } from '../terms.js';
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
  groupOf?: ((code: string) => GroupId | null) | undefined;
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
const gradedCode = computed(() => {
  const state = props.standing?.transcriptStatus;
  return state === 'passed' || state === 'failed' ? (props.course?.code ?? null) : null;
});
const audit = useAsyncLoad('the course grade', async () => (gradedCode.value ? fetchAudit() : null), gradedCode);
const record = computed(() =>
  readyAudit(audit.data.value)
    ?.groups.flatMap((item) => item.courses)
    .find((item) => item.code === gradedCode.value && item.status === props.standing?.transcriptStatus && item.grade !== null),
);
const memberships = computed(() => (detail.data.value?.memberships ?? []).filter((membership) => membership.curriculumCode === props.curriculumCode));

const membershipName = (membership: CourseMembership) => localGroupName({ name: membership.requirementGroupName, nameEn: membership.requirementGroupNameEn }, locale.lang);
const membershipColour = (membership: CourseMembership) => groupColour({ name: membership.requirementGroupName, kind: membership.kind });

const linked = (codes: readonly string[]) => codes.map((code) => ({ code, course: props.courseOf(code), group: props.groupOf?.(code) ?? null }));
const missing = computed(() => props.standing?.missingPrerequisites ?? []);
const otherPrerequisites = computed(() => props.course?.prerequisites?.filter((code) => !missing.value.includes(code)) ?? []);
const showsPrerequisites = computed(() => missing.value.length === 0 || otherPrerequisites.value.length > 0);
const prerequisitesRecorded = computed(() => props.course?.prerequisites !== null);
const prerequisitesWord = computed(() => (prerequisitesRecorded.value ? m.value.noPrerequisite : m.value.notRecorded));
const showsPath = computed(() => otherPrerequisites.value.length > 0 || props.unlocks.length > 0);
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

const periodsText = computed(() => periods.value.map(([kind, n]) => `${kind} ${n}`).join(' · '));

function follow(code: string): void {
  emit('open', code);
  void focusOnceRendered(body);
}
</script>

<template>
  <ModalDialog variant="drawer" :open="course !== null" labelledby="course-title" :title="name" @close="emit('close')">
    <template v-if="other" #subtitle>{{ other }}</template>
    <div v-if="course" ref="body" class="course-body" tabindex="-1">
      <div class="facts">
        <span :class="['code', group ? ['c', groupClass(group)] : '']">{{ course.code }}</span>
        <span>{{ m.credits(course.credits) }}</span>
        <StandingChip v-if="standing?.transcriptStatus" :standing="standing.transcriptStatus" :aria-hidden="record ? 'true' : undefined" data-test="transcript-note" />
        <CourseOutcome v-if="record" :status="record.status" :result="record.result" :grade="record.grade" data-test="course-grade" />
        <StandingChip v-if="standing?.readiness === 'available'" standing="available" data-test="readiness-note" />
      </div>
      <div v-if="standing?.readiness === 'locked'" class="callout warn" data-test="readiness-note">
        <Icon name="lock" />
        <div class="missing">
          <b>{{ m.standings.locked }}</b>
          <template v-if="missing.length">
            <div class="needs">
              <span>{{ `${m.needsFirst} ` }}</span>
              <CourseLinks :courses="linked(missing)" @open="follow" />
            </div>
          </template>
        </div>
      </div>
      <div v-if="showsPath" class="path" data-test="course-path">
        <div v-if="showsPrerequisites" :class="['path-side', { 'sr-only': !prerequisitesRecorded }]">
          <span class="path-label">{{ m.prerequisites }}</span>
          <div data-test="no-prerequisites">
            <CourseLinks v-if="otherPrerequisites.length" :courses="linked(otherPrerequisites)" :aria-label="m.prerequisites" @open="follow" />
            <span v-else class="none" :title="prerequisitesWord"><span class="sr-only">{{ prerequisitesWord }}</span></span>
          </div>
        </div>
        <div class="path-here" aria-hidden="true">
          <Icon v-if="showsPrerequisites && prerequisitesRecorded" name="right" size="sm" />
          <span :class="['code', group ? ['c', groupClass(group)] : '']">{{ course.code }}</span>
          <Icon v-if="unlocks.length" name="right" size="sm" />
        </div>
        <div v-if="unlocks.length" class="path-side after">
          <span class="path-label">{{ m.unlocks }}</span>
          <CourseLinks :courses="linked(unlocks.map((item) => item.code))" :aria-label="m.unlocks" data-test="unlocks" @open="follow" />
        </div>
      </div>
      <dl class="kv">
        <template v-if="showsPrerequisites && !showsPath">
          <dt :class="{ 'sr-only': !prerequisitesRecorded }">{{ m.prerequisites }}</dt>
          <dd :class="{ 'sr-only': !prerequisitesRecorded }" data-test="no-prerequisites">
            <span class="none" :title="prerequisitesWord"><span class="sr-only">{{ prerequisitesWord }}</span></span>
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
        <template v-if="course.offeringTerms === null">
          <dt class="sr-only">{{ m.offeredIn }}</dt>
          <dd class="sr-only" data-test="offering-terms">{{ m.notRecorded }}</dd>
        </template>
        <template v-else>
          <dt>{{ m.offeredIn }}</dt>
          <dd>
            <span class="sr-only" data-test="offering-terms">{{ m.terms(course.offeringTerms) }}</span>
            <span class="terms" aria-hidden="true">
              <span
                v-for="term in TERM_NUMBERS"
                :key="term"
                :class="['chip', course.offeringTerms.includes(term) ? 'ink' : 'line']"
                :data-offered="course.offeringTerms.includes(term)"
              >{{ m.termLabel(term) }}</span>
            </span>
          </dd>
        </template>
        <template v-if="periods.length">
          <dt>{{ m.periods }}</dt>
          <dd :title="periodsText" data-test="class-hours">
            <span class="sr-only">{{ periodsText }}</span>
            <div :class="['hours', group ? groupClass(group) : '']" aria-hidden="true">
              <div class="hours-bar"><i v-for="[kind, n] in periods" :key="kind" :style="{ flexGrow: n }"></i></div>
              <div class="hours-key">
                <span v-for="[kind, n] in periods" :key="kind"><i></i><b>{{ n }}</b>{{ kind }}</span>
              </div>
            </div>
          </dd>
        </template>
        <dt>{{ m.memberships }}</dt>
        <dd data-test="memberships">
          <LoadSwap :status="detail.status.value" :failed-text="m.membershipsFailed" @retry="detail.reload">
            <template #skeleton><Skeleton shape="text" width="70%" /></template>
            <ul class="memberships">
              <li v-for="membership in memberships" :key="membership.requirementGroupId">
                <details v-if="schoolTextOf(membership.requirementGroupId)" class="rule">
                  <summary class="group">
                    <span :class="['band-mark', groupClass(membershipColour(membership))]" aria-hidden="true"></span>{{ membershipName(membership) }}<Icon name="down" size="sm" />
                  </summary>
                  <p class="school-text" data-test="official-rule">{{ schoolTextOf(membership.requirementGroupId) }}</p>
                </details>
                <span v-else class="group"><span :class="['band-mark', groupClass(membershipColour(membership))]" aria-hidden="true"></span>{{ membershipName(membership) }}</span>
              </li>
            </ul>
          </LoadSwap>
        </dd>
      </dl>
      <RouterLink class="btn block" :to="{ name: 'plans' }" data-test="open-planner" @click="emit('close')">
        <Icon name="columns" size="sm" />{{ m.openPlans }}
      </RouterLink>
    </div>
  </ModalDialog>
</template>

<style scoped>
.course-body { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; min-width: 0; }
.course-body:focus { outline: none; }
.facts { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 14px; font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); }
.facts .code { font-size: var(--fs-sm); }
.missing { display: grid; gap: 6px; min-width: 0; }
.needs { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }

.path { display: flex; align-items: flex-start; gap: 10px; }
.path-side { display: grid; gap: 6px; min-width: 0; max-width: 42%; }
.path-side.after { flex: 1; max-width: none; }
.path-label { font-size: var(--fs-xs); line-height: 18px; color: var(--ink-3); }
.path-here { flex: none; display: flex; align-items: center; gap: 10px; min-height: 28px; margin-top: 24px; color: var(--ink-3); }
.path-here .code { color: var(--ink); }
.path .none { display: flex; align-items: center; min-height: 28px; }

.kv { margin: 0; display: grid; grid-template-columns: 112px minmax(0, 1fr); gap: 16px; font-size: var(--fs-md); }
.kv dt { color: var(--ink-3); }
.kv dt:has(+ dd > .terms) { padding-top: 2px; }
.kv dd { margin: 0; min-width: 0; }
.none { color: var(--ink-3); }
.none::before { content: '–'; content: '–' / ''; }
.terms { display: flex; flex-wrap: wrap; gap: 6px; }
.terms .chip.line { color: var(--ink-3); }

.hours { --hours: var(--c, var(--info)); display: grid; gap: 8px; padding-top: 6px; }
.hours-bar { display: flex; gap: 2px; height: 10px; border-radius: var(--r-pill); overflow: hidden; }
.hours-bar i { flex: 1 1 0; min-width: 4px; }
.hours i { background: var(--hours); print-color-adjust: exact; }
.hours-bar i:nth-child(2), .hours-key span:nth-child(2) i { background: color-mix(in oklab, var(--hours) 45%, var(--surface)); }
.hours-bar i:nth-child(3), .hours-key span:nth-child(3) i { background: color-mix(in oklab, var(--hours) 60%, var(--ink)); }
.hours-bar i:nth-child(4), .hours-key span:nth-child(4) i { background: var(--ink-3); }
.hours-key { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: var(--fs-sm); line-height: 20px; color: var(--ink-2); }
.hours-key span { display: inline-flex; align-items: baseline; gap: 6px; }
.hours-key i { flex: none; width: 9px; height: 9px; width: 1cap; height: 1cap; border-radius: var(--r-pill); }
.hours-key b { font-weight: 600; color: var(--ink); }

.memberships { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.group { display: flex; align-items: flex-start; gap: 8px; }
.group .band-mark { margin-top: 0.4em; }
.rule summary { list-style: none; cursor: pointer; }
.rule summary::-webkit-details-marker { display: none; }
.rule summary .icon { margin: 0.2em 0 0 auto; color: var(--ink-3); transition: transform var(--dur-small) var(--ease-spring); }
.rule[open] summary .icon { transform: rotate(180deg); }
.school-text { margin: 6px 0 0 20px; font-size: var(--fs-sm); line-height: 1.5; color: var(--ink-2); }

@media (max-width: 620px) {
  .kv { grid-template-columns: 96px minmax(0, 1fr); }
}
</style>
