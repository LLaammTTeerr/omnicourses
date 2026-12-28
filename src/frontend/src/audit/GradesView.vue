<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import CountUp from '../components/CountUp.vue';
import EmptyState from '../components/EmptyState.vue';
import ProgressBar from '../components/ProgressBar.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseNamesByCode, matches } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { groupClass, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { termKey, termName, type Term } from '../terms.js';
import type { TermAttempt } from './api.js';
import AuditGate from './AuditGate.vue';
import CourseOutcome from './CourseOutcome.vue';
import GradesTrend from './GradesTrend.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { formatAverage, shownGroups, useAudit } from './present.js';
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
const TOP_GRADE = 10;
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

const colours = computed(() => new Map<string, GroupId>((audit.value ? shownGroups(audit.value) : []).flatMap(({ group, colour }) => group.courses.filter((course) => course.status !== 'counted_in_other_group').map((course) => [course.code, colour] as const))));
const badgeOf = (code: string) => ['code', ...(colours.value.has(code) ? ['c', groupClass(colours.value.get(code)!)] : [])];

const opened = ref<ReadonlySet<string>>(new Set());
function toggle(code: string): void {
  const next = new Set(opened.value);
  if (!next.delete(code)) next.add(code);
  opened.value = next;
}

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

function lastCompletedTermKey(code: string): string | undefined {
  const last = terms.value.findLast(({ attempts }) => attempts.some((attempt) => attempt.code === code && !attempt.inProgress));
  return last && termKey(last.term);
}
const sameTermNotes = computed(() => {
  const warnings = (audit.value?.warnings ?? []).filter(({ code, courseCode }) => code === 'same_term_attempts' && [EVERY_TERM, lastCompletedTermKey(courseCode)].includes(selectedTerm.value));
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
        <section :class="['card', 'overview', { alone: trend.length < TREND_MIN_TERMS }]" :aria-label="m.cumulativeGpa">
          <div class="tiles">
            <div class="stat-tile"><div class="stat-label">{{ m.cumulativeGpa }}</div><div class="stat-value"><span data-test="gpa-accumulated-average"><CountUp v-if="a.gpa.accumulatedAverage !== null" :value="a.gpa.accumulatedAverage" :format="average" /><template v-else>–</template></span><small>{{ m.outOfTen }}</small></div></div>
            <div class="stat-tile"><div class="stat-label">{{ m.passed }}</div><div class="stat-value"><CountUp :value="a.credits.towardTotal" /><small v-if="a.credits.totalRequired !== null">/{{ a.credits.totalRequired }}</small></div></div>
            <div class="stat-tile"><div class="stat-label">{{ m.classification }}</div><div class="stat-value">{{ a.gpa.classification ? m.classifications[a.gpa.classification] : '–' }}</div></div>
          </div>
          <GradesTrend v-if="trend.length >= TREND_MIN_TERMS" class="stat-tile" :points="trend" />
        </section>

        <WhatIfGrades :audit="a" />

        <section class="card flush" aria-labelledby="grades-title">
          <h2 id="grades-title" class="sr-only">{{ m.courses }}</h2>
          <div class="filters no-print">
            <span class="search-field"><Icon name="search" size="sm" /><input v-model="query" type="search" class="input" :aria-label="m.gradesSearch" :placeholder="m.gradesSearch" data-test="grade-search" /></span>
            <SelectMenu v-model="selectedTerm" :options="termOptions" :aria-label="m.term" data-test="grade-term-filter" />
          </div>
          <StatusRegion><EmptyState v-if="!courses.length" icon="search" :title="m.gradesNoResults" data-test="grade-empty" /></StatusRegion>
          <table v-if="courses.length" class="table grades">
            <thead>
              <tr>
                <template v-for="key in COLUMNS" :key="key">
                  <th scope="col" :class="['col', key, { r: key !== 'course' }]" :aria-sort="ariaSort(key)">
                    <button type="button" :data-test="`sort-${key}`" @click="sortBy(key)"><span>{{ columnName(key) }}</span><span class="sorted"><Icon v-if="sort?.key === key" :name="sort.descending ? 'down' : 'up'" size="sm" /></span></button>
                  </th>
                  <td v-if="key === 'course'" class="col bar"></td>
                </template>
                <td class="col more"></td>
              </tr>
            </thead>
            <tbody v-for="section in sections" :key="section.key">
              <tr v-if="section.summary" class="term" data-test="grade-term">
                <th scope="rowgroup">{{ termLabel(section.summary.term) }}</th>
                <td class="bar"></td>
                <td class="r">{{ section.summary.credits }}</td>
                <td class="r" data-test="grade-term-average">{{ section.summary.average === null ? '' : m.gradesAverage(average(section.summary.average)) }}</td>
                <td></td>
              </tr>
              <template v-for="course in section.courses" :key="course.code">
                <tr :class="{ retaken: course.attempts.length > 1 }" data-test="grade-course" @click="course.attempts.length > 1 && toggle(course.code)">
                  <td>
                    <div class="course">
                      <h3><span class="name">{{ course.name }}</span> <span class="badge"><span :class="badgeOf(course.code)">{{ course.code }}</span></span></h3>
                      <span class="about small t2">
                        <span v-if="!section.summary">{{ termLabel(course.shown.term) }}</span>
                        <span v-if="course.attempts.length > 1">{{ m.gradesAttempts(course.attempts.length) }}</span>
                        <span v-if="outside.has(course.code)" data-test="grade-outside">{{ m.gradesOutside }}</span>
                        <span v-if="sameTermNotes.has(course.code)" :title="sameTermNotes.get(course.code)"><Icon name="info" size="sm" /><span class="sr-only">{{ sameTermNotes.get(course.code) }}</span></span>
                      </span>
                    </div>
                  </td>
                  <td class="bar" aria-hidden="true"><ProgressBar v-if="course.shown.grade !== null && colours.has(course.code)" :label="course.name" :max="TOP_GRADE" :value="course.shown.grade" :tone="colours.get(course.code)!" amount="none" /></td>
                  <td class="r">{{ course.shown.credits }}</td>
                  <td class="r"><CourseOutcome :status="outcomeOf(course.shown)" :result="course.shown.result" :grade="course.shown.grade" data-test="grade-result" /></td>
                  <td class="more"><button v-if="course.attempts.length > 1" type="button" class="btn ghost sm icon-only" :aria-label="m.attemptsOf(course.code)" :aria-expanded="opened.has(course.code)" data-test="grade-attempts" @click.stop="toggle(course.code)"><Icon name="down" size="sm" class="chevron" /></button></td>
                </tr>
                <template v-if="opened.has(course.code)">
                  <tr v-for="attempt in course.attempts" :key="attempt.key" class="attempt" data-test="grade-attempt">
                    <td>{{ termLabel(attempt.term) }}<span v-if="attempt.name !== course.name" class="small t2"> · {{ attempt.name }}</span></td>
                    <td class="bar" aria-hidden="true"><ProgressBar v-if="attempt.grade !== null && colours.has(course.code)" :label="course.name" :max="TOP_GRADE" :value="attempt.grade" :tone="colours.get(course.code)!" amount="none" /></td>
                    <td class="r">{{ attempt.credits }}</td>
                    <td class="r"><CourseOutcome :status="outcomeOf(attempt)" :result="attempt.result" :grade="attempt.grade" /></td>
                    <td></td>
                  </tr>
                  <tr v-if="sameTermNotes.has(course.code)" class="attempt"><td colspan="5" class="small t2">{{ sameTermNotes.get(course.code) }}</td></tr>
                </template>
              </template>
            </tbody>
          </table>
        </section>
      </template>
    </AuditGate>
  </div>
</template>

<style scoped>
.overview { display: grid; grid-template-columns: 240px minmax(0, 1fr); gap: 12px; }
.tiles { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.overview.alone { grid-template-columns: minmax(0, 1fr); }
.alone .tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.filters { display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, 240px); gap: 12px; padding: 18px var(--inset) 12px; }
.grades { table-layout: fixed; }
.col.bar { width: 28%; }
.col.credits { width: 5.75rem; }
.col.grade { width: 8.75rem; }
.col.more { width: 58px; }
.grades thead :is(th, td) { border-bottom: 0; }
.grades thead button { display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; border-radius: var(--r-xs); }
.grades thead .r button { flex-direction: row-reverse; }
.grades thead button:focus-visible { outline: 2px solid var(--info); outline-offset: 4px; }
.sorted { display: grid; flex: none; width: 16px; height: 16px; }
@media (hover: hover) { .grades thead button:hover { color: var(--ink); } }
.grades :is(th, td):first-child { padding-left: var(--inset); }
.grades :is(th, td).more, .grades tr > :last-child { padding-inline: 0 14px; text-align: right; }
.grades tbody td { height: 64px; padding-block: 8px; vertical-align: middle; font-variant-numeric: tabular-nums; }
.grades tbody .term :is(th, td) { height: 40px; padding-block: 8px; background: var(--surface-2); color: var(--ink); font-weight: 600; font-size: var(--fs-md); white-space: nowrap; }
.course { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 4px 12px; }
.course h3 { display: contents; }
.name { grid-column: 1 / -1; font-size: var(--fs-md); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.badge { grid-area: 2 / 1; display: flex; }
.about { grid-area: 2 / 2; display: flex; flex-wrap: wrap; gap: 0 12px; line-height: 1.35; }
.about > span { display: inline-flex; align-items: center; }
.grades :deep(.outcome b) { font-size: var(--fs-lg); }
.retaken { cursor: pointer; }
.chevron { transition: transform var(--dur-small) var(--ease-move); }
[aria-expanded='true'] > .chevron { transform: rotate(180deg); }
.grades tbody .attempt td { height: 44px; background: var(--surface-2); font-size: var(--fs-md); }
.grades .attempt :deep(.outcome b) { font-size: var(--fs-md); }
@media (hover: hover) { .grades tbody tr:not(.term, .attempt):hover td { background: color-mix(in oklab, var(--surface-2) 60%, var(--surface)); } }
@media (max-width: 760px) {
  .overview { grid-template-columns: minmax(0, 1fr); padding: 16px; }
  .tiles, .alone .tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tiles > :last-child { grid-column: 1 / -1; }
  .filters { grid-template-columns: minmax(0, 1fr); }
  .grades .bar { display: none; }
  .course { display: flex; flex-wrap: wrap; }
  .name { flex-basis: 100%; }
  .grades :is(th, td) { padding-inline: 4px; }
  .col.credits { width: 3.25rem; }
  .col.grade { width: 5.5rem; }
  .col.more { width: 40px; }
  .grades tr > :last-child { padding-inline: 0 8px; }
}
</style>
