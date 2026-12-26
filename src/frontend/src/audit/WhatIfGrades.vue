<script setup lang="ts">
import { computed, ref } from 'vue';
import LoadFailed from '../components/LoadFailed.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseNamesByCode } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import { sameTerm, termKey, termName } from '../terms.js';
import type { DegreeAudit } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { formatScore } from './present.js';
import { courseKey, useWhatIf } from './what-if.js';

const NO_VALUE = '—';

const props = defineProps<{ audit: DegreeAudit }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { typed, status, projected, retry, isRefused } = useWhatIf();
const heading = ref<HTMLHeadingElement | null>(null);
const askAgain = runThenFocus(retry, heading);

const terms = computed(() => {
  const names = courseNamesByCode(props.audit.groups, locale.lang);
  return props.audit.terms.flatMap(({ term, attempts }) => {
    const inProgress = new Map(attempts.filter((attempt) => attempt.inProgress).map(({ code, name }) => [code, names.get(code) ?? name]));
    const courses = [...inProgress].map(([code, name]) => ({ key: courseKey(term, code), code, name }));
    return courses.length ? [{ term, label: termName(term, locale.lang), courses }] : [];
  });
});
const severalTerms = computed(() => terms.value.length > 1);

const score = (value: number | null) => formatScore(value, locale.lang) ?? NO_VALUE;

const figuresOf = ({ terms: summaries, gpa }: DegreeAudit): string[] => [
  ...terms.value.map(({ term }) => score(summaries.find((summary) => sameTerm(summary.term, term))?.average ?? null)),
  score(gpa.accumulatedAverage),
  gpa.classification ? m.value.classifications[gpa.classification] : NO_VALUE,
];

const figures = computed(() => {
  const termLabels = severalTerms.value ? terms.value.map(({ label }) => m.value.whatIfAverageOf(label)) : [m.value.termAverage];
  const now = figuresOf(props.audit);
  const then = projected.value && figuresOf(projected.value);
  return [...termLabels, m.value.whatIfAccumulated, m.value.classification].map((label, i) => ({ label, now: now[i], then: then?.[i] }));
});
</script>

<template>
  <section v-if="terms.length" class="card what-if" aria-labelledby="what-if-title" data-test="what-if">
    <h2 id="what-if-title" ref="heading" tabindex="-1">{{ m.whatIf }}</h2>

    <div class="courses">
      <template v-for="{ term, label, courses } in terms" :key="termKey(term)">
        <h3 v-if="severalTerms">{{ label }}</h3>
        <ul>
          <li v-for="{ key, code, name } in courses" :key="key">
            <label :for="`what-if-${key}`"><span class="sr-only">{{ m.grade }}</span> <span class="code">{{ code }}</span> {{ name }}</label>
            <input
              :id="`what-if-${key}`"
              v-model="typed[key]"
              class="input"
              inputmode="decimal"
              autocomplete="off"
              :aria-invalid="isRefused(key) || undefined"
              :aria-describedby="isRefused(key) ? `what-if-problem-${key}` : undefined"
              data-test="what-if-grade"
            />
            <small v-if="isRefused(key)" :id="`what-if-problem-${key}`" class="field-error" role="alert">{{ m.whatIfBadGrade }}</small>
          </li>
        </ul>
      </template>
    </div>

    <div class="box figures">
      <table>
        <thead>
          <tr>
            <td></td>
            <th scope="col">{{ m.whatIfNow }}</th>
            <th scope="col">{{ m.whatIfProjected }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="{ label, now, then } in figures" :key="label" data-test="what-if-figure">
            <th scope="row">{{ label }}</th>
            <td>{{ now }}</td>
            <td>
              <template v-if="then"><span aria-hidden="true">→</span> <b>{{ then }}</b></template>
              <span v-else-if="status === 'loading'" class="t3" aria-hidden="true">→ …</span>
              <template v-else>{{ NO_VALUE }}</template>
            </td>
          </tr>
        </tbody>
      </table>
      <LoadFailed v-if="status === 'failed'" :text="m.whatIfFailed" @retry="askAgain" />
    </div>

    <StatusRegion class="sr-only">
      <span v-if="projected" data-test="what-if-said">{{ m.whatIfProjected }}: {{ figures.map(({ label, then }) => `${label} ${then}`).join('; ') }}</span>
    </StatusRegion>
  </section>
</template>

<style scoped>
.what-if { display: grid; grid-template-columns: minmax(0, 1fr) min(380px, 50%); gap: 12px 32px; align-items: start; }
.what-if > h2 { grid-column: 1 / -1; }
.courses h3 { padding-block: 10px 4px; }
.courses ul { list-style: none; margin: 0; padding: 0; }
.courses li { display: grid; grid-template-columns: minmax(0, 1fr) 72px; gap: 4px 16px; align-items: center; padding-block: 5px; }
.courses label { overflow-wrap: anywhere; }
.field-error { grid-column: 1 / -1; }
.figures { display: grid; gap: 12px; }
.figures table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.figures :is(th, td) { padding: 5px 0 5px 12px; text-align: right; font-weight: inherit; white-space: nowrap; }
.figures :is(th, td):first-child { padding-left: 0; text-align: left; white-space: normal; overflow-wrap: anywhere; }
.figures :is(th, td):last-child { text-align: left; }
.figures thead th { font-size: 12.5px; font-weight: 650; color: var(--ink-3); }
@media (max-width: 760px) {
  .what-if { grid-template-columns: minmax(0, 1fr); }
  .figures { padding: 12px 0 0; border-top: 1px solid var(--edge); border-radius: 0; background: none; }
}
@media (max-width: 380px) {
  .figures table { font-size: 14px; }
  .figures :is(th, td) { padding-left: 8px; }
}
</style>
