<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import CountUp from '../components/CountUp.vue';
import LoadFailed from '../components/LoadFailed.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { courseNamesByCode } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { groupClass } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { sameTerm, termKey, termName } from '../terms.js';
import type { DegreeAudit } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { formatAverage, shownGroups } from './present.js';
import { courseKey, useWhatIf } from './what-if.js';

const NO_VALUE = '–';
const GRADE_RANGE = '0–10';

const props = defineProps<{ audit: DegreeAudit }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);
const { typed, status, projected, retry, isRefused } = useWhatIf();
const heading = ref<HTMLHeadingElement | null>(null);
const askAgain = runThenFocus(retry, heading);

const terms = computed(() => {
  const names = courseNamesByCode(props.audit.groups, locale.lang);
  const badges = new Map(shownGroups(props.audit).flatMap(({ group, colour }) => group.courses.map(({ code }) => [code, `c ${groupClass(colour)}`])));
  return props.audit.terms.flatMap(({ term, attempts }) => {
    const inProgress = new Map(attempts.filter((attempt) => attempt.inProgress).map(({ code, name }) => [code, names.get(code) ?? name]));
    const courses = [...inProgress].map(([code, name]) => ({ key: courseKey(term, code), code, name, badge: badges.get(code) }));
    return courses.length ? [{ term, label: termName(term, locale.lang), courses }] : [];
  });
});
const severalTerms = computed(() => terms.value.length > 1);

const score = (value: number | null) => formatAverage(value, locale.lang);

interface Figure {
  text: string;
  value: number | null;
}
const scored = (value: number | null): Figure => ({ text: score(value), value });
const figuresOf = ({ terms: summaries, gpa }: DegreeAudit): Figure[] => [
  ...terms.value.map(({ term }) => scored(summaries.find((summary) => sameTerm(summary.term, term))?.average ?? null)),
  scored(gpa.accumulatedAverage),
  { text: gpa.classification ? m.value.classifications[gpa.classification] : NO_VALUE, value: null },
];

const lastProjected = shallowRef<Figure[] | null>(null);
watch(projected, (_now, before) => {
  if (before) lastProjected.value = figuresOf(before);
});

const figures = computed(() => {
  const termLabels = severalTerms.value ? terms.value.map(({ label }) => m.value.whatIfAverageOf(label)) : [m.value.termAverage];
  const now = figuresOf(props.audit);
  const then = projected.value && figuresOf(projected.value);
  return [...termLabels, m.value.cumulativeGpa, m.value.classification].map((label, i) => ({ label, now: now[i], then: then?.[i], from: lastProjected.value?.[i]?.value ?? now[i]?.value ?? then?.[i]?.value ?? undefined }));
});
</script>

<template>
  <section v-if="terms.length" class="card flush" aria-labelledby="what-if-title" data-test="what-if">
    <div class="card-head"><h2 id="what-if-title" ref="heading" tabindex="-1">{{ m.whatIf }}</h2></div>
    <div class="what-if">
      <div class="courses">
        <template v-for="{ term, label, courses } in terms" :key="termKey(term)">
          <h3 v-if="severalTerms">{{ label }}</h3>
          <ul>
            <li v-for="{ key, code, name, badge } in courses" :key="key">
              <label :for="`what-if-${key}`"><span class="sr-only">{{ m.grade }}</span> <span class="badge"><span :class="['code', badge]">{{ code }}</span></span> <span class="course-name">{{ name }}</span></label>
              <input
                :id="`what-if-${key}`"
                v-model="typed[key]"
                class="input"
                inputmode="decimal"
                autocomplete="off"
                :placeholder="GRADE_RANGE"
                :aria-invalid="isRefused(key) || undefined"
                :aria-describedby="isRefused(key) ? `what-if-problem-${key}` : undefined"
                data-test="what-if-grade"
              />
              <p class="field-msg"><span v-if="isRefused(key)" :id="`what-if-problem-${key}`" role="alert"><Icon name="alert" size="sm" />{{ m.whatIfBadGrade }}</span></p>
            </li>
          </ul>
        </template>
        <div class="form-msg"><LoadFailed v-if="status === 'failed'" :text="m.whatIfFailed" @retry="askAgain" /></div>
      </div>

      <div class="figures">
        <div class="table-panel"><table class="panel-table">
          <thead>
            <tr>
              <td></td>
              <th scope="col" class="num">{{ m.whatIfNow }}</th>
              <th scope="col" class="num">{{ m.whatIfProjected }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="{ label, now, then, from } in figures" :key="label" data-test="what-if-figure">
              <th scope="row">{{ label }}</th>
              <td class="num">{{ now!.text }}</td>
              <td class="num">
                <b v-if="then"><CountUp v-if="then.value !== null" :value="then.value" :from="from" :format="score" rolls /><template v-else>{{ then.text }}</template></b>
                <Skeleton v-else-if="status === 'loading'" class="awaited" width="44px" />
                <template v-else>{{ NO_VALUE }}</template>
              </td>
            </tr>
          </tbody>
        </table></div>
      </div>
    </div>

    <StatusRegion class="sr-only">
      <span v-if="projected" data-test="what-if-said">{{ m.whatIfProjected }}: {{ figures.map(({ label, then }) => `${label} ${then!.text}`).join('; ') }}</span>
    </StatusRegion>
  </section>
</template>

<style scoped>
.what-if { display: grid; grid-template-columns: minmax(0, 1fr) min(400px, 50%); gap: 16px 48px; align-items: start; padding: 0 var(--inset) 18px; }
.courses h3 { padding-block: 8px; font-size: var(--fs-md); }
.courses ul { list-style: none; margin: 0; padding: 0; }
.courses li { display: grid; grid-template-columns: minmax(0, 1fr) 80px; gap: 4px 16px; align-items: center; }
.courses label { display: grid; grid-template-columns: 92px minmax(0, 1fr); align-items: center; font-size: var(--fs-md); overflow-wrap: anywhere; }
.courses .input { text-align: right; }
.courses .field-msg { grid-column: 1 / -1; }
.field-msg span { display: flex; justify-content: flex-end; gap: 6px; }
.figures { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; font-variant-numeric: tabular-nums; }
.figures thead > tr > :first-child { width: 44%; }
.figures .num { white-space: normal; }
.courses .form-msg { min-height: 76px; }
.courses .form-msg :deep(.load-failed-text) { flex-basis: 100px; }
.awaited { justify-items: end; }
@media (max-width: 760px) {
  .what-if { grid-template-columns: minmax(0, 1fr); padding: 0 var(--inset) 16px; }
  .courses .field-msg:empty { min-height: 0; }
  .courses { display: contents; }
  .courses .form-msg { order: 1; }
  .courses .form-msg:not(:has(> *)) { display: none; }
}
@media (max-width: 380px) {
  .courses label { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .figures .panel-table { font-size: var(--fs-sm); }
}
</style>
