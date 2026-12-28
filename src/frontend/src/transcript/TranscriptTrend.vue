<script setup lang="ts">
import { computed } from 'vue';
import type { TermSummary } from '../audit/api.js';
import { formatAverage } from '../audit/present.js';
import { useLocale, useMessages } from '../locale.js';
import { termKey } from '../terms.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';

const TOP_GRADE = 10;
const USUAL_FLOOR = 6;
const MOST_LINES = 6;
const FULL_PERCENT = 100;

const props = defineProps<{ terms: readonly TermSummary[] }>();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);

const floor = computed(() => Math.max(0, Math.min(USUAL_FLOOR, Math.floor(Math.min(...props.terms.map(({ average }) => average ?? TOP_GRADE))) - 1)));
const heightOf = (grade: number): number => ((TOP_GRADE - grade) / (TOP_GRADE - floor.value)) * FULL_PERCENT;
const lines = computed(() => {
  const step = TOP_GRADE - floor.value > MOST_LINES ? 2 : 1;
  return Array.from({ length: Math.ceil((TOP_GRADE - floor.value) / step) }, (_unused, i) => TOP_GRADE - i * step);
});
const points = computed(() =>
  props.terms.flatMap(({ term, average, credits }, i) =>
    average === null
      ? []
      : [{ key: termKey(term), name: m.value.term(term.year, term.number), tick: m.value.termTick(term.year, term.number), average: formatAverage(average, locale.lang), credits, x: ((i + 0.5) / props.terms.length) * FULL_PERCENT, y: heightOf(average) }],
  ),
);
const path = computed(() => points.value.map(({ x, y }) => `${x},${y}`).join(' '));
</script>

<template>
  <figure class="trend" data-test="score-trend">
    <figcaption>{{ m.gpaByTerm }}</figcaption>
    <div class="plot">
      <span v-for="grade in lines" :key="grade" class="line" :style="{ top: `${heightOf(grade)}%` }" aria-hidden="true"><b>{{ grade }}</b></span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline :points="path" /></svg>
      <span
        v-for="point in points"
        :key="point.key"
        class="point"
        role="img"
        tabindex="0"
        :aria-label="`${point.name}, ${m.gpa} ${point.average}, ${point.credits} ${m.creditUnit}`"
        :style="{ left: `${point.x}%`, top: `${point.y}%` }"
        data-test="score-point"
      >
        <i></i>
        <span class="tip">
          <b>{{ point.name }}</b>
          <span><span>{{ m.gpa }}</span><b>{{ point.average }}</b></span>
          <span><span>{{ m.creditsHead }}</span><b>{{ point.credits }}</b></span>
        </span>
      </span>
    </div>
    <div class="ticks" aria-hidden="true"><span v-for="point in points" :key="point.key">{{ point.tick }}</span></div>
  </figure>
</template>

<style scoped>
.trend { --axis: 22px; display: grid; gap: 12px; min-width: 0; margin: 0; padding: 14px 16px; border-radius: var(--r-sm); background: var(--surface-2); }
figcaption { font-size: var(--fs-body); font-weight: 600; line-height: 1.3; }
.plot { position: relative; height: 130px; margin-left: var(--axis); }
.line { position: absolute; inset-inline: 0; border-top: 1px solid var(--line); }
.line b { position: absolute; top: -9px; left: calc(-1 * var(--axis)); font-size: var(--fs-xs); font-weight: 500; line-height: 18px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
polyline { fill: none; stroke: var(--acc); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.point { position: absolute; display: grid; place-items: center; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: var(--r-pill); outline-offset: -6px; }
.point:is(:hover, :focus-visible) { z-index: 2; }
.point > i { width: 11px; height: 11px; border-radius: var(--r-pill); background: var(--acc); box-shadow: 0 0 0 2.5px var(--surface-2); transition: transform var(--dur-press) var(--ease-out); print-color-adjust: exact; }
.point:is(:hover, :focus-visible) > i { transform: scale(1.35); }
.tip {
  position: absolute; bottom: 36px; left: 50%; display: grid; gap: 3px; min-width: 176px; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface); box-shadow: var(--shadow-lg);
  font-size: var(--fs-sm); white-space: nowrap; pointer-events: none; transform: translateX(-50%); opacity: 0; visibility: hidden; transition: opacity var(--dur-press) var(--ease-out), visibility var(--dur-press);
}
.point:is(:hover, :focus-visible) > .tip { opacity: 1; visibility: visible; }
.tip > b { margin-bottom: 3px; }
.tip b { font-weight: 600; font-variant-numeric: tabular-nums; }
.tip > span { display: flex; justify-content: space-between; gap: 20px; color: var(--ink-2); }
.tip > span b { color: var(--ink); }
.point:nth-child(1 of .point) > .tip { left: 0; transform: none; }
.point:nth-last-child(1 of .point) > .tip { right: 0; left: auto; transform: none; }
.ticks { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; margin-left: var(--axis); font-size: var(--fs-xs); color: var(--ink-3); text-align: center; font-variant-numeric: tabular-nums; }
@media screen {
  :root[data-theme='dark'] .tip { background: var(--surface-3); }
}
</style>
