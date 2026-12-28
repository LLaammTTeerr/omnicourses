<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import EmptyState from '../components/EmptyState.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseNamesByCode, matches } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { termKey, termName, type Term } from '../terms.js';
import type { TermAttempt } from './api.js';
import AuditGate from './AuditGate.vue';
import CourseOutcome from './CourseOutcome.vue';
import GradesTrend from './GradesTrend.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { formatAverage, useAudit } from './present.js';
import WhatIfGrades from './WhatIfGrades.vue';

type RecordedAttempt = TermAttempt & { term: Term; key: string };
type SortKey = 'course' | 'credits' | 'grade';

interface GradedCourse {
  code: string;
  name: string;
  attempts: RecordedAttempt[];
  shown: RecordedAttempt;
}

const TREND_MIN_TERMS = 3;
const EVERY_TERM = '';

const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);
const retry = runThenFocus(reload, heading);
usePageTitle(() => m.value.gradesTitle);

const selectedTerm = ref(EVERY_TERM);
const query = ref('');
const sort = ref<{ key: SortKey; descending: boolean } | null>(null);

const terms = computed(() => audit.value?.terms ?? []);
const newestFirst = computed(() => [...terms.value].reverse());
const termOptions = computed(() => [{ value: EVERY_TERM, label: m.value.gradesAllTerms }, ...newestFirst.value.map(({ term }) => ({ value: termKey(term), label: termName(term, locale.lang) }))]);
const trend = computed(() => terms.value.flatMap(({ term, average }) => (average === null ? [] : [{ term, average }])));
const names = computed(() => courseNamesByCode(audit.value?.groups ?? [], locale.lang));
const catalog = computed(() => new Map(audit.value?.groups.flatMap((group) => group.courses.filter((course) => course.status !== 'counted_in_other_group').map((course) => [course.code, course] as const)) ?? []));

const outcomeOf = (attempt: TermAttempt) => (attempt.inProgress ? 'in_progress' : attempt.passed ? 'passed' : 'failed');

function countedAttempt(code: string, attempts: RecordedAttempt[]): RecordedAttempt {
  const counted = catalog.value.get(code);
  return attempts.findLast((attempt) => attempt.grade === counted?.grade && outcomeOf(attempt) === counted?.status) ?? attempts.at(-1)!;
}

const courses = computed<GradedCourse[]>(() => {
  const histories = new Map<string, RecordedAttempt[]>();
  for (const { term, attempts } of terms.value) {
    const key = termKey(term);
    if (selectedTerm.value && selectedTerm.value !== key) continue;
    for (const [index, attempt] of attempts.entries()) {
      histories.set(attempt.code, [...(histories.get(attempt.code) ?? []), { ...attempt, term, key: `${key}-${index}` }]);
    }
  }
  return [...histories]
    .map(([code, attempts]) => ({ code, name: names.value.get(code) ?? attempts[0]!.name, attempts, shown: countedAttempt(code, attempts) }))
    .filter(({ code, name, attempts }) => matches(query.value, code, name, ...attempts.map((attempt) => attempt.name)))
    .sort((a, b) => a.code.localeCompare(b.code));
});

const COMPARE: Record<SortKey, (a: GradedCourse, b: GradedCourse) => number> = {
  course: (a, b) => a.name.localeCompare(b.name, locale.lang),
  credits: (a, b) => a.shown.credits - b.shown.credits,
  grade: (a, b) => (a.shown.grade ?? 0) - (b.shown.grade ?? 0),
};

const sections = computed(() => {
  const by = sort.value;
  if (by) {
    const graded = (course: GradedCourse) => by.key !== 'grade' || course.shown.grade !== null;
    const sorted = courses.value.filter(graded).sort((a, b) => COMPARE[by.key](a, b) * (by.descending ? -1 : 1));
    return [{ key: 'sorted', summary: null, courses: [...sorted, ...courses.value.filter((course) => !graded(course))] }];
  }
  return newestFirst.value
    .map((summary) => ({ key: termKey(summary.term), summary, courses: courses.value.filter((course) => termKey(course.shown.term) === termKey(summary.term)) }))
    .filter((section) => section.courses.length > 0);
});

function sortBy(key: SortKey): void {
  const startsDescending = key !== 'course';
  if (sort.value?.key !== key) sort.value = { key, descending: startsDescending };
  else if (sort.value.descending === startsDescending) sort.value = { key, descending: !startsDescending };
  else sort.value = null;
}
const ariaSort = (key: SortKey) => (sort.value?.key !== key ? 'none' : sort.value.descending ? 'descending' : 'ascending');

const COLUMNS: readonly SortKey[] = ['course', 'credits', 'grade'];
const columnName = (key: SortKey): string => ({ course: m.value.course, credits: m.value.credits, grade: m.value.grade })[key];

const sameTermNotes = computed(() => {
  const warnings = (audit.value?.warnings ?? []).filter(({ code }) => code === 'same_term_attempts');
  return new Map(warnings.map((warning) => [warning.courseCode, m.value.warnings.same_term_attempts(warning)]));
});

const outside = computed(() => new Set(audit.value?.unmatchedCourses.map((course) => course.code)));

const average = (value: number | null) => formatAverage(value, locale.lang);
const termLabel = (term: Term) => termName(term, locale.lang);
</script>

<template>
  <div class="page">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.gradesTitle }}</h1>
      <div class="head-actions">
        <RouterLink class="btn" :to="{ name: 'audit' }">{{ m.auditTitle }}</RouterLink>
      </div>
    </header>

    <AuditGate :status="status" :data="data" transcript-first :no-transcript-title="m.gradesNoTranscript" @retry="retry">
      <template #skeleton>
        <div class="stack">
          <Skeleton shape="block" height="190px" />
          <div class="card flush"><Skeleton shape="row" :count="8" /></div>
        </div>
      </template>
      <template #default="{ audit: a }">
        <section class="card overview" :aria-label="m.cumulativeGpa">
          <div class="gpa">
            <span class="small t2">{{ m.cumulativeGpa }}</span>
            <span><b data-test="gpa-accumulated-average">{{ average(a.gpa.accumulatedAverage) }}</b><span class="t3">{{ m.outOfTen }}</span></span>
            <span v-if="a.gpa.classification" class="small">{{ m.classifications[a.gpa.classification] }}</span>
          </div>
          <GradesTrend v-if="trend.length >= TREND_MIN_TERMS" :points="trend" />
        </section>

        <WhatIfGrades :audit="a" />

        <section class="card flush" aria-labelledby="grades-title">
          <h2 id="grades-title" class="sr-only">{{ m.courses }}</h2>
          <div class="filters">
            <span class="search-field"><Icon name="search" size="sm" /><input v-model="query" type="search" class="input" :aria-label="m.gradesSearch" :placeholder="m.gradesSearch" data-test="grade-search" /></span>
            <SelectMenu v-model="selectedTerm" :options="termOptions" :aria-label="m.term" data-test="grade-term-filter" />
          </div>
          <StatusRegion><EmptyState v-if="!courses.length" icon="search" :title="m.gradesNoResults" data-test="grade-empty" /></StatusRegion>
          <table v-if="courses.length" class="table grades">
            <thead>
              <tr>
                <th v-for="key in COLUMNS" :key="key" scope="col" :class="{ r: key !== 'course' }" :aria-sort="ariaSort(key)">
                  <button type="button" :data-test="`sort-${key}`" @click="sortBy(key)">{{ columnName(key) }}<Icon v-if="sort?.key === key" :name="sort.descending ? 'down' : 'up'" size="sm" /></button>
                </th>
              </tr>
            </thead>
            <tbody v-for="section in sections" :key="section.key">
              <tr v-if="section.summary" class="term" data-test="grade-term">
                <th scope="rowgroup" colspan="2">{{ termLabel(section.summary.term) }}</th>
                <td class="r" data-test="grade-term-average">{{ section.summary.average === null ? '' : m.gradesAverage(average(section.summary.average)) }}</td>
              </tr>
              <tr v-for="course in section.courses" :key="course.code" data-test="grade-course">
                <td class="course">
                  <h3><span>{{ course.name }}</span> <span class="code">{{ course.code }}</span></h3>
                  <p v-if="outside.has(course.code)"><span class="chip" data-test="grade-outside">{{ m.gradesOutside }}</span></p>
                  <p v-if="!section.summary" class="small t3">{{ termLabel(course.shown.term) }}</p>
                  <p v-if="sameTermNotes.has(course.code)" class="small t2">{{ sameTermNotes.get(course.code) }}</p>
                  <details v-if="course.attempts.length > 1">
                    <summary><span class="sr-only">{{ course.code }} </span>{{ m.gradesAttempts(course.attempts.length) }}<Icon name="down" size="sm" /></summary>
                    <ul>
                      <li v-for="attempt in course.attempts" :key="attempt.key" data-test="grade-attempt">
                        <span>{{ termLabel(attempt.term) }}<span v-if="attempt.name !== course.name" class="small t3"> · {{ attempt.name }}</span></span>
                        <CourseOutcome :status="outcomeOf(attempt)" :result="attempt.result" :grade="attempt.grade" />
                      </li>
                    </ul>
                  </details>
                </td>
                <td class="r">{{ course.shown.credits }}</td>
                <td class="r"><CourseOutcome :status="outcomeOf(course.shown)" :result="course.shown.result" :grade="course.shown.grade" data-test="grade-result" /></td>
              </tr>
            </tbody>
          </table>
        </section>
      </template>
    </AuditGate>
  </div>
</template>

<style scoped>
.overview { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 22px 48px; align-items: center; }
.gpa { display: grid; gap: 4px; }
.gpa b { font: 700 var(--fs-hero)/1 var(--display); letter-spacing: -0.035em; font-variant-numeric: proportional-nums; }
.filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, 240px); gap: 12px; padding: 18px 22px 12px; }
.grades thead button { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; border-radius: var(--r-xs); }
.grades thead button:focus-visible { outline: 2px solid var(--info); outline-offset: 4px; }
@media (hover: hover) { .grades thead button:hover { color: var(--ink); } }
.grades :is(th, td):first-child { padding-left: 22px; }
.grades :is(th, td):last-child { padding-right: 22px; }
.grades td { vertical-align: top; font-variant-numeric: tabular-nums; }
.term :is(th, td) { padding-block: 8px; background: var(--surface-2); color: var(--ink); font-weight: 600; font-size: var(--fs-md); vertical-align: middle; white-space: nowrap; }
.course h3 { display: grid; grid-template-columns: minmax(0, 1fr) 110px; align-items: center; gap: 12px; font-size: var(--fs-md); font-weight: 500; overflow-wrap: anywhere; }
.course h3 .code { justify-self: start; }
.course p { margin-top: 4px; }
.course .chip { white-space: normal; }
summary { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; list-style: none; cursor: pointer; font-size: var(--fs-sm); color: var(--ink-2); border-radius: var(--r-xs); }
summary::-webkit-details-marker { display: none; }
summary .icon { transition: transform var(--dur-small) var(--ease-move); }
details[open] summary .icon { transform: rotate(180deg); }
ul { list-style: none; margin: 8px 0 0; padding: 0 12px; background: var(--surface-2); border-radius: var(--r-sm); }
li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding: 8px 0; }
li + li { border-top: 1px solid var(--edge); }
@media (max-width: 680px) {
  .overview { grid-template-columns: minmax(0, 1fr); }
  .filters { padding: 16px 16px 8px; grid-template-columns: minmax(0, 1fr); }
  .course h3 { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .grades .outcome { flex-wrap: wrap; gap: 4px 8px; }
  .grades :is(th, td) { padding-inline: 8px; }
  .grades :is(th, td):first-child { padding-left: 16px; }
  .grades :is(th, td):last-child { padding-right: 16px; }
}
@media (max-width: 380px) {
  .grades :is(th, td) { padding-inline: 4px; }
  .grades .outcome :deep(.chip) { padding-inline: 6px; gap: 4px; }
  .grades :is(th, td):first-child { padding-left: 12px; }
  .grades :is(th, td):last-child { padding-right: 12px; }
}
</style>
