<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termKey, termName } from '../terms.js';
import type { TermSummary } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { formatAverage, hasCreditsLeftOutOfLoad, hasPassedCreditsLeftOut } from './present.js';

const TOP_GRADE = 10;
const FULL_PERCENT = 100;
const TIP_OFFSET = 16;
const TIP_EDGE = 8;

const props = defineProps<{ terms: readonly TermSummary[] }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);

const average = (value: number | null) => formatAverage(value, locale.lang);

function changeOf(points: number | null) {
  if (!points) return null;
  return points > 0 ? { icon: 'up' as const, way: 'rise', text: `+${average(points)}` } : { icon: 'down' as const, way: 'fall', text: `−${average(-points)}` };
}

const minimumOf = (term: TermSummary): number | null => term.capViolations.find((violation) => violation.rule === 'below_minimum')?.limit ?? null;
const scale = computed(() => Math.max(1, ...props.terms.flatMap((term) => [term.loadCredits, term.passedCredits, minimumOf(term) ?? 0])));
const widthOf = (credits: number): string => `${(credits / scale.value) * FULL_PERCENT}%`;

const rows = computed(() => {
  let previous: number | null = null;
  return props.terms.map((term) => {
    const change = term.average === null || previous === null ? null : term.average - previous;
    previous = term.average ?? previous;
    return {
      term,
      key: termKey(term.term),
      name: termName(term.term, locale.lang),
      minimum: minimumOf(term),
      scores: [
        { test: 'term-average', label: m.value.termAverage, value: term.average, change: changeOf(change) },
        { test: 'term-cumulative', label: m.value.cumulative, value: term.cumulativeAccumulatedAverage, change: changeOf(term.cumulativeAccumulatedAverageChange) },
      ],
    };
  });
});
const violations = computed(() => rows.value.flatMap(({ term, key, name }) => term.capViolations.map((violation) => ({ key: `${key}-${violation.rule}`, name, violation }))));
const brokenRules = computed(() => [...new Set(violations.value.map(({ violation }) => violation.rule))]);

const tipBox = ref<HTMLElement | null>(null);
const tipKey = ref<string | null>(null);
const place = ref({ x: 0, y: 0 });
const tipped = computed(() => rows.value.find((row) => row.key === tipKey.value));
const beside = (at: number, size: number, limit: number): number => Math.max(TIP_EDGE, at + TIP_OFFSET + size > limit - TIP_EDGE ? at - size - TIP_OFFSET : at + TIP_OFFSET);

async function showTip(key: string, x: number, y: number): Promise<void> {
  tipKey.value = key;
  await nextTick();
  const { offsetWidth, offsetHeight } = tipBox.value ?? { offsetWidth: 0, offsetHeight: 0 };
  place.value = { x: beside(x, offsetWidth, innerWidth), y: beside(y, offsetHeight, innerHeight) };
}
const pointAt = (key: string, { clientX, clientY }: PointerEvent) => showTip(key, clientX, clientY);
function focusOn(key: string, { currentTarget }: FocusEvent): void {
  const { left, bottom } = (currentTarget as HTMLElement).getBoundingClientRect();
  void showTip(key, left, bottom);
}
const hideTip = (): void => void (tipKey.value = null);
</script>

<template>
  <section class="card flush" aria-labelledby="au-terms-title">
    <div class="card-head"><h2 id="au-terms-title">{{ m.termsTitle }}</h2></div>
    <div class="table-wrap">
      <table class="table au-terms" data-test="terms">
        <thead>
          <tr>
            <th scope="col">{{ m.term }}</th>
            <th scope="col" class="au-credits-col"><span :title="m.passedHint" data-test="term-passed-header">{{ m.passed }}</span> / {{ m.load }}</th>
            <th scope="col" class="r au-score-col">{{ m.termAverage }}</th>
            <th scope="col" class="r au-score-col">{{ m.cumulative }}</th>
          </tr>
        </thead>
        <tbody @keydown.esc="hideTip">
          <tr
            v-for="{ term: t, key, name, minimum, scores } in rows"
            :key="key"
            tabindex="0"
            :class="{ short: minimum !== null }"
            :data-test="`term-${key}`"
            @pointermove="pointAt(key, $event)"
            @pointerleave="hideTip"
            @focus="focusOn(key, $event)"
            @blur="hideTip"
          >
            <th scope="row" class="au-term-name">
              <b>{{ name }}</b>
              <span v-if="t.kind === 'summer'" class="small t2"> · {{ m.termKinds.summer }}</span>
              <span v-for="v in t.capViolations" :key="v.rule" class="mark warn"><Icon name="alert" size="sm" /><span class="sr-only" data-test="cap-violation">{{ m.capRules[v.rule](v.credits, v.limit) }}</span><span class="sr-only" data-test="cap-description">{{ m.capRoutes[v.rule] }}</span></span>
            </th>
            <td class="au-credits-cell" :data-label="`${m.passed} / ${m.load}`">
              <span class="au-load">
                <span class="load-bar" aria-hidden="true">
                  <i class="done" :style="{ width: widthOf(t.passedCredits) }"></i>
                  <i class="rest" :style="{ width: widthOf(Math.max(0, t.loadCredits - t.passedCredits)) }"></i>
                  <i v-if="minimum !== null" class="minimum" :style="{ left: widthOf(minimum) }" data-test="minimum-tick"></i>
                </span>
                <span class="amount">
                  <b data-test="term-passed">{{ t.passedCredits }}</b>
                  <span class="t3"> / </span>
                  <span data-test="term-credits">{{ t.loadCredits }}</span>
                  <span v-if="hasPassedCreditsLeftOut(t)" class="mark after" :title="m.passedHint"><Icon name="info" size="sm" /><span class="sr-only" data-test="term-passed-note">{{ m.passedHint }}</span></span>
                  <span v-if="hasCreditsLeftOutOfLoad(t)" class="mark after" :title="m.exemptNotCounted"><Icon name="info" size="sm" /><span class="sr-only" data-test="term-exempt-note">{{ m.exemptNotCounted }}</span></span>
                </span>
              </span>
            </td>
            <td v-for="score in scores" :key="score.test" class="r" :data-label="score.label">
              <span class="au-score">
                <span class="value">
                  <span v-if="score.change" :class="['change', score.change.way]" :data-test="`${score.test}-change`"><Icon :name="score.change.icon" size="sm" />{{ score.change.text }}</span>
                  <b :data-test="score.test">{{ average(score.value) }}</b>
                </span>
                <span class="scale" aria-hidden="true"><i v-if="score.value !== null" :style="{ left: `${(score.value / TOP_GRADE) * FULL_PERCENT}%` }"></i></span>
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <ul v-if="violations.length" class="au-violations" data-test="cap-violations">
      <li v-for="{ key, name, violation } in violations" :key="key"><Icon name="alert" size="sm" /><span><b>{{ name }}</b> · {{ m.capRules[violation.rule](violation.credits, violation.limit) }}</span></li>
    </ul>
    <p v-for="rule in brokenRules" :key="rule" class="au-route small t2 print-only" data-test="cap-route">{{ m.capRoutes[rule] }}</p>
    <Teleport to="body">
      <div v-if="tipped" ref="tipBox" class="au-tip" role="tooltip" :style="{ transform: `translate(${place.x}px,${place.y}px)` }">
        <b>{{ tipped.name }}</b>
        <p><span>{{ m.load }}</span><span>{{ tipped.term.loadCredits }}</span></p>
        <p><span>{{ m.passed }}</span><span>{{ tipped.term.passedCredits }}</span></p>
        <p v-for="score in tipped.scores" :key="score.test"><span>{{ score.label }}</span><span>{{ average(score.value) }}</span></p>
        <p v-for="v in tipped.term.capViolations" :key="v.rule" class="why">{{ m.capRoutes[v.rule] }}</p>
      </div>
    </Teleport>
  </section>
</template>

<style scoped>
.au-terms td, .au-terms tbody th { font-variant-numeric: tabular-nums; }
.au-credits-col { width: 40%; }
.au-score-col { width: 18%; }
.au-terms tbody tr > * { transition: background-color var(--dur-small) var(--ease-out); }
.au-terms tbody tr:is(:hover, :focus-visible) > * { background: var(--surface-2); }
.au-terms tbody tr:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.au-load { display: flex; flex-direction: row-reverse; align-items: center; gap: 16px; }
.load-bar { position: relative; display: flex; flex: 1; min-width: 0; height: 10px; border-radius: var(--r-pill); background: var(--surface-2); }
.load-bar i { flex: none; height: 100%; }
.load-bar .done { background: var(--info); border-radius: var(--r-pill) 0 0 var(--r-pill); }
.load-bar .rest { background: color-mix(in oklab, var(--info) 30%, var(--surface)); border-radius: 0 var(--r-pill) var(--r-pill) 0; }
.short .load-bar .done { background: var(--warn); }
.short .load-bar .rest { background: color-mix(in oklab, var(--warn) 30%, var(--surface)); }
.load-bar .minimum { position: absolute; top: -5px; bottom: -5px; height: auto; width: 2px; margin-left: -1px; background: repeating-linear-gradient(var(--ink) 0 4px, transparent 4px 7px); }
.amount { flex: none; min-width: 80px; white-space: nowrap; }
.au-score { display: grid; gap: 6px; justify-items: end; }
.value { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
.change { display: inline-flex; align-items: center; justify-content: flex-end; gap: 2px; min-width: 60px; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-2); }
.change.rise { color: color-mix(in oklab, var(--ok) 80%, var(--ink)); }
.change.fall { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.value b { min-width: 4ch; text-align: right; }
.scale { position: relative; width: 88px; height: 4px; border-radius: var(--r-pill); background: var(--surface-3); }
.scale i { position: absolute; top: 50%; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--ink); }
.mark { display: inline-flex; margin-right: 8px; vertical-align: middle; color: var(--ink-3); }
.mark.after { margin: 0 0 0 8px; }
.au-term-name .mark { margin: 0 0 0 8px; }
.mark.warn, .au-violations .icon { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.au-violations { list-style: none; margin: 0; padding: 12px var(--inset); display: flex; flex-wrap: wrap; gap: 8px 24px; font-size: var(--fs-md); }
.au-violations li { display: flex; align-items: center; gap: 8px; }
.au-route { padding: 0 var(--inset) 12px; }
.au-tip { position: fixed; left: 0; top: 0; z-index: 80; pointer-events: none; min-width: 200px; max-width: min(320px, calc(100vw - 16px)); padding: 12px; border-radius: var(--r-sm); background: var(--ink); color: var(--on-ink); font-size: var(--fs-sm); box-shadow: var(--shadow-lg); }
.au-tip p { display: flex; justify-content: space-between; gap: 16px; }
.au-tip p span:last-child { font-weight: 600; font-variant-numeric: tabular-nums; }
.au-tip .why { display: block; margin-top: 8px; }
@media (min-width: 681px) {
  .au-terms :is(th, td):first-child { padding-left: var(--inset); }
  .au-terms :is(th, td):last-child { padding-right: var(--inset); }
}
@media (max-width: 680px) {
  .au-terms thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .au-terms, .au-terms tbody { display: block; }
  .au-terms tbody tr { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; padding: 12px var(--inset); border-top: 1px solid var(--line); }
  .au-terms tbody tr:first-child { border-top: 0; }
  .au-terms tbody tr > * { display: block; padding: 0; border: 0; text-align: left; min-width: 0; background: none; }
  .au-terms tbody tr:is(:hover, :focus-visible) { background: var(--surface-2); }
  .au-terms tbody tr:is(:hover, :focus-visible) > * { background: none; }
  .au-terms td[data-label]::before { content: attr(data-label); display: block; color: var(--ink-2); font-size: var(--fs-sm); }
  .au-terms tbody th.au-term-name, .au-terms td.au-credits-cell { grid-column: 1 / -1; }
  .au-score { justify-items: start; }
}
@media print {
  .au-term-name b { white-space: nowrap; }
}
</style>
