<script setup lang="ts">
import { computed, ref } from 'vue';
import type { TermSummary } from '../audit/api.js';
import { AUDIT_MESSAGES } from '../audit/messages.js';
import { formatAverage, termTick } from '../audit/present.js';
import { useLocale, useMessages } from '../locale.js';
import { termKey } from '../terms.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import ScoreTip, { type TipAt } from './ScoreTip.vue';

const TOP_GRADE = 10;
const USUAL_FLOOR = 6;
const MOST_LINES = 6;
const FULL_PERCENT = 100;

const props = defineProps<{ terms: readonly TermSummary[] }>();
const emit = defineEmits<{ point: [key: string | null] }>();
const locale = useLocale();
const m = useMessages(TRANSCRIPT_MESSAGES);
const words = useMessages(AUDIT_MESSAGES);

const floor = computed(() => Math.max(0, Math.min(USUAL_FLOOR, Math.floor(Math.min(...props.terms.map(({ average }) => average ?? TOP_GRADE))) - 1)));
const heightOf = (grade: number): number => ((TOP_GRADE - grade) / (TOP_GRADE - floor.value)) * FULL_PERCENT;
const lines = computed(() => {
  const step = TOP_GRADE - floor.value > MOST_LINES ? 2 : 1;
  return Array.from({ length: Math.ceil((TOP_GRADE - floor.value) / step) }, (_unused, i) => TOP_GRADE - i * step);
});
const points = computed(() =>
  props.terms.flatMap(({ term, average, credits, cumulativeAccumulatedAverage }, i) => {
    if (average === null) return [];
    const lines = [
      { label: m.value.gpa, value: formatAverage(average, locale.lang) },
      { label: words.value.credits, value: String(credits) },
      ...(cumulativeAccumulatedAverage === null ? [] : [{ label: words.value.cumulativeGpa, value: formatAverage(cumulativeAccumulatedAverage, locale.lang) }]),
    ];
    return [{ key: termKey(term), title: m.value.term(term.year, term.number), tickParts: termTick(term, locale.lang).split(' '), lines, x: ((i + 0.5) / props.terms.length) * FULL_PERCENT, y: heightOf(average) }];
  }),
);
type Point = (typeof points.value)[number];
const labelOf = ({ title, lines }: Point): string => [title, ...lines.map(({ label, value }) => `${label} ${value}`)].join(', ');
const path = computed(() => points.value.map(({ x, y }) => `${x},${y}`).join(' '));

const tip = ref<TipAt | null>(null);
const lit = ref<string | null>(null);
function point(at: Point | null, x = 0, y = 0): void {
  tip.value = at && { title: at.title, lines: at.lines, x, y };
  const key = at?.key ?? null;
  if (lit.value === key) return;
  lit.value = key;
  emit('point', key);
}
function pointFocused(at: Point, { currentTarget }: FocusEvent): void {
  const { left, width, top, height } = (currentTarget as HTMLElement).getBoundingClientRect();
  point(at, left + width / 2, top + height / 2);
}
</script>

<template>
  <figure class="trend stat-tile" data-test="score-trend">
    <figcaption class="stat-label">{{ m.gpaByTerm }}</figcaption>
    <div class="plot">
      <span v-for="grade in lines" :key="grade" class="line" :style="{ top: `${heightOf(grade)}%` }" aria-hidden="true"><b>{{ grade }}</b></span>
      <svg class="revealed" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline :points="path" /></svg>
      <span
        v-for="at in points"
        :key="at.key"
        :class="['point', { dim: lit !== null && lit !== at.key }]"
        role="img"
        tabindex="0"
        :aria-label="labelOf(at)"
        :style="{ left: `${at.x}%`, top: `${at.y}%` }"
        data-test="score-point"
        @pointermove="point(at, $event.clientX, $event.clientY)"
        @pointerleave="point(null)"
        @focus="pointFocused(at, $event)"
        @blur="point(null)"
        @keydown.esc="point(null)"
      ><i></i></span>
    </div>
    <div class="ticks" aria-hidden="true"><span v-for="at in points" :key="at.key" class="tick"><span v-for="part in at.tickParts" :key="part">{{ part }}</span></span></div>
    <ScoreTip v-if="tip" :tip="tip" />
  </figure>
</template>

<style scoped>
.trend { --axis: 22px; container-type: inline-size; display: grid; gap: 12px; margin: 0; }
.plot { position: relative; height: 130px; margin-left: var(--axis); }
.line { position: absolute; inset-inline: 0; border-top: 1px solid var(--line); }
.line b { position: absolute; top: -9px; left: calc(-1 * var(--axis)); font-size: var(--fs-xs); font-weight: 500; line-height: 18px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
polyline { fill: none; stroke: var(--acc); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
.point { position: absolute; display: grid; place-items: center; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: var(--r-pill); outline-offset: -6px; }
.point:is(:hover, :focus-visible) { z-index: 2; }
.point > i { width: 11px; height: 11px; border-radius: var(--r-pill); background: var(--acc); box-shadow: 0 0 0 2.5px var(--surface-2); transition: transform var(--dur-small) var(--ease-spring), opacity var(--dur-small) var(--ease-out); print-color-adjust: exact; }
.point:is(:hover, :focus-visible) > i { transform: scale(1.35); }
.point.dim > i { opacity: 0.35; }
.ticks { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; margin-left: var(--axis); font-size: var(--fs-xs); color: var(--ink-2); text-align: center; font-variant-numeric: tabular-nums; }
.tick { display: flex; justify-content: center; gap: 0.3em; white-space: nowrap; }
@container (max-width: 480px) {
  .tick { flex-direction: column; align-items: center; gap: 0; line-height: 1.35; }
}
</style>
