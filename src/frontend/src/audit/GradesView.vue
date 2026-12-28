<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import StatusRegion from '../components/StatusRegion.vue';
import { courseName, matches } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import { termKey, termName, type Term } from '../terms.js';
import type { TermAttempt } from './api.js';
import AuditGate from './AuditGate.vue';
import { AUDIT_MESSAGES } from './messages.js';
import { formatScore, share, useAudit } from './present.js';

type RecordedAttempt = TermAttempt & { term: Term; key: string };

const SCORE_SCALE = 10;

const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { status, data, reload, audit } = useAudit();
const heading = ref<HTMLHeadingElement | null>(null);
const retry = runThenFocus(reload, heading);
const selectedTerm = ref('');
const query = ref('');
const terms = computed(() => audit.value?.terms ?? []);
const catalog = computed(() => new Map(audit.value?.groups.flatMap((group) => group.courses.map((course) => [course.code, course] as const)) ?? []));

const courses = computed(() => {
  const histories = new Map<string, RecordedAttempt[]>();
  for (const { term, attempts } of terms.value) {
    const key = termKey(term);
    if (selectedTerm.value && selectedTerm.value !== key) continue;
    for (const [index, attempt] of attempts.entries()) {
      const history = histories.get(attempt.code) ?? [];
      history.push({ ...attempt, term, key: `${key}-${index}` });
      histories.set(attempt.code, history);
    }
  }
  return [...histories]
    .map(([code, attempts]) => {
      const course = catalog.value.get(code);
      return { code, name: course ? courseName(course, locale.lang) : attempts[0]!.name, attempts };
    })
    .filter(({ code, name, attempts }) => matches(query.value, code, name, ...attempts.map((attempt) => attempt.name)))
    .sort((a, b) => a.code.localeCompare(b.code));
});

function outcome(attempt: TermAttempt): 'in_progress' | 'exempt' | 'passed' | 'failed' {
  if (attempt.inProgress) return 'in_progress';
  if (attempt.result === 'exempt') return 'exempt';
  return attempt.passed ? 'passed' : 'failed';
}

function chooseTerm(term: Term): void {
  const key = termKey(term);
  selectedTerm.value = selectedTerm.value === key ? '' : key;
}

const sameTermNotes = computed(() => {
  const warnings = (audit.value?.warnings ?? []).filter(({ code }) => code === 'same_term_attempts');
  return new Map(warnings.map((warning) => [warning.courseCode, m.value.warnings.same_term_attempts(warning)]));
});

const score = (value: number | null) => formatScore(value, locale.lang);
const termLabel = (term: Term) => termName(term, locale.lang);
usePageTitle(() => m.value.gradesTitle);
</script>

<template>
  <div class="page">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.gradesTitle }}</h1>
      <div class="head-actions">
        <RouterLink class="btn" :to="{ name: 'audit' }">{{ m.auditTitle }}</RouterLink>
      </div>
    </header>

    <AuditGate :status="status" :data="data" @retry="retry">
      <template v-if="terms.length">
        <section class="card grades-section" aria-labelledby="grades-trend-title">
          <h2 id="grades-trend-title">{{ m.gradesTrend }}</h2>
          <ul class="grades-list term-trend">
            <li v-for="summary in terms" :key="termKey(summary.term)">
              <button
                type="button"
                class="btn trend-row"
                :aria-pressed="selectedTerm === termKey(summary.term)"
                aria-controls="grades-courses"
                data-test="grade-term"
                @click="chooseTerm(summary.term)"
              >
                <span>{{ termLabel(summary.term) }}</span>
                <span class="trend-score">{{ score(summary.average) ?? m.gradesNoAverage }}</span>
                <span v-if="summary.average !== null" class="meter" aria-hidden="true">
                  <i :style="{ width: `${share(summary.average, SCORE_SCALE)}%` }"></i>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <section id="grades-courses" class="card grades-section" aria-labelledby="grades-courses-title">
          <h2 id="grades-courses-title">{{ m.gradesCourses }}</h2>
          <div class="grade-filters">
            <label class="field">
              <span>{{ m.term }}</span>
              <select v-model="selectedTerm" class="select" data-test="grade-term-filter">
                <option value="">{{ m.gradesAllTerms }}</option>
                <option v-for="summary in terms" :key="termKey(summary.term)" :value="termKey(summary.term)">{{ termLabel(summary.term) }}</option>
              </select>
            </label>
            <label class="field">
              <span>{{ m.gradesSearch }}</span>
              <input v-model="query" type="search" class="input" data-test="grade-search" />
            </label>
          </div>
          <StatusRegion>
            <p v-if="!courses.length" class="small t2" data-test="grade-empty">{{ m.gradesNoResults }}</p>
          </StatusRegion>
          <ul v-if="courses.length" class="grades-list course-list">
            <li v-for="course in courses" :key="course.code" data-test="grade-course">
              <h3 class="course-heading"><span class="code">{{ course.code }}</span> {{ course.name }}</h3>
              <p v-if="sameTermNotes.has(course.code)" class="same-term-note small t2">{{ sameTermNotes.get(course.code) }}</p>
              <component :is="course.attempts.length > 1 ? 'details' : 'div'">
                <summary v-if="course.attempts.length > 1" class="course-attempts">
                  <span class="sr-only">{{ course.code }} </span>
                  <span class="small t3">{{ m.gradesAttempts(course.attempts.length) }}</span>
                  <span v-if="course.attempts.some((attempt) => outcome(attempt) === 'failed')" class="chip bad">{{ m.gradesHasFailure }}</span>
                </summary>
                <ul class="grades-list attempt-list">
                  <li v-for="attempt in course.attempts" :key="attempt.key" class="attempt" data-test="grade-attempt">
                    <div>
                      <span>{{ termLabel(attempt.term) }}</span>
                      <span v-if="attempt.name !== course.name" class="attempt-name small t3">{{ attempt.name }}</span>
                    </div>
                    <span v-if="outcome(attempt) === 'failed'" class="chip bad" data-test="grade-failed">{{ m.statuses.failed }}</span>
                    <span v-else-if="outcome(attempt) === 'exempt'" class="chip">{{ m.results.exempt }}</span>
                    <span v-else-if="outcome(attempt) === 'in_progress'" class="chip info">{{ m.statuses.in_progress }}</span>
                    <span v-else class="chip ok">{{ m.statuses.passed }}</span>
                    <span class="attempt-score"><span class="small t3">{{ m.grade }}</span> <b data-test="grade-score">{{ score(attempt.grade) ?? '—' }}</b></span>
                  </li>
                </ul>
              </component>
            </li>
          </ul>
        </section>
      </template>
    </AuditGate>
  </div>
</template>

<style scoped>
.grades-section { display: grid; gap: 12px; }
.grades-list { list-style: none; margin: 0; padding: 0; }
.term-trend { display: grid; gap: 6px; }
.trend-row {
  width: 100%; display: grid; grid-template-columns: minmax(0, 11rem) minmax(0, 1fr) max-content;
  grid-template-areas: 'term bar score'; text-align: start; white-space: normal; padding-block: 8px;
}
.trend-row[aria-pressed='true'] { border-color: var(--info); background: var(--surface-2); }
.trend-score { grid-area: score; justify-self: end; font-variant-numeric: tabular-nums; }
.trend-row .meter { grid-area: bar; }
.trend-row .meter > i { background: var(--acc); }
.grade-filters, .attempt { display: grid; gap: 8px 16px; align-items: center; }
.grade-filters { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr); }
.course-list > li { border-top: 1px solid var(--edge); }
.course-heading { padding-block: 10px; overflow-wrap: anywhere; }
.course-heading > * { margin-inline-end: 6px; }
.same-term-note { padding-bottom: 10px; overflow-wrap: anywhere; }
.course-attempts { cursor: pointer; padding-bottom: 10px; overflow-wrap: anywhere; }
.course-attempts .chip { margin-block: 3px; }
.attempt-list { display: grid; gap: 6px; margin-bottom: 10px; }
.attempt {
  grid-template-columns: minmax(0, 1fr) max-content max-content; padding: 8px 12px;
  background: var(--surface-2); border-radius: var(--r-sm); overflow-wrap: anywhere;
}
.attempt-name { display: block; }
.attempt-score { font-variant-numeric: tabular-nums; }
@media (max-width: 520px) {
  .trend-row { grid-template-columns: minmax(0, 1fr) max-content; grid-template-areas: 'term score' 'bar bar'; }
  .grade-filters { grid-template-columns: minmax(0, 1fr); }
  .attempt { grid-template-columns: minmax(0, 1fr) max-content; }
  .attempt > div { grid-column: 1 / -1; }
}
</style>
