<script setup lang="ts">
import { computed } from 'vue';
import { useLocale, useMessages } from '../locale.js';
import { termKey, type Term } from '../terms.js';
import { AUDIT_MESSAGES } from './messages.js';
import { formatAverage, termTick } from './present.js';

const SCALE_MARGIN = 0.4;
const FULL_PERCENT = 100;

const props = defineProps<{ points: readonly { term: Term; average: number }[] }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);

const plotted = computed(() => {
  const averages = props.points.map((point) => point.average);
  const low = Math.min(...averages) - SCALE_MARGIN;
  const high = Math.max(...averages) + SCALE_MARGIN;
  const isValley = (i: number): boolean => i > 0 && i < averages.length - 1 && averages[i]! < Math.min(averages[i - 1]!, averages[i + 1]!);
  return props.points.map(({ term, average }, i) => ({
    valley: isValley(i),
    key: termKey(term),
    tick: termTick(term, locale.lang),
    tickParts: termTick(term, locale.lang).split(' '),
    value: formatAverage(average, locale.lang),
    x: ((i + 0.5) / props.points.length) * FULL_PERCENT,
    y: ((high - average) / (high - low)) * FULL_PERCENT,
  }));
});
const line = computed(() => plotted.value.map(({ x, y }) => `${x},${y}`).join(' '));
</script>

<template>
  <figure class="trend" data-test="grade-trend">
    <figcaption class="stat-label">{{ m.gradesByTerm }}</figcaption>
    <div class="scroll">
      <div class="chart" :style="{ '--points': points.length }">
        <svg class="revealed" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline :points="line" /></svg>
        <ol>
        <li v-for="point in plotted" :key="point.key" tabindex="0" :title="`${point.tick} · ${point.value}`" data-test="grade-point">
          <span class="plot"><span :class="['point', { valley: point.valley }]" :style="{ top: `${point.y}%` }"><b>{{ point.value }}</b></span></span>
          <span class="tick"><span v-for="part in point.tickParts" :key="part">{{ part }}</span></span>
        </li>
        </ol>
      </div>
    </div>
  </figure>
</template>

<style scoped>
.trend { container-type: inline-size; margin: 0; display: grid; gap: 12px; min-width: 0; }
.scroll { overflow-x: auto; }
.chart { --plot: 132px; --step: 68px; position: relative; padding-top: 22px; min-width: calc(var(--points) * var(--step)); }
ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(var(--points), minmax(var(--step), 1fr)); }
li { display: grid; justify-items: center; gap: 20px; transition: opacity var(--dur-small) var(--ease-out); }
ol:has(li:hover, li:focus-visible) li:not(:hover, :focus-visible) { opacity: 0.35; }
li:is(:hover, :focus-visible) .point { transform: scale(1.4); }
.plot { position: relative; width: 100%; height: var(--plot); }
.point { position: absolute; left: 50%; width: 9px; height: 9px; margin: -4.5px 0 0 -4.5px; border-radius: 50%; background: var(--info); box-shadow: 0 0 0 2px var(--surface-2); z-index: 1; transition: transform var(--dur-small) var(--ease-spring); }
.point b { position: absolute; bottom: calc(100% + 4px); left: 50%; transform: translateX(-50%); font-size: var(--fs-sm); font-weight: 600; font-variant-numeric: tabular-nums; }
.valley b { bottom: auto; top: calc(100% + 4px); }
.tick { display: flex; gap: 0.3em; font-size: var(--fs-xs); color: var(--ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
svg { position: absolute; left: 0; top: 22px; width: 100%; height: var(--plot); }
polyline { fill: none; stroke: var(--info); stroke-width: 2; vector-effect: non-scaling-stroke; stroke-linejoin: round; }
@container (max-width: 480px) {
  .chart { --step: 38px; }
  .tick { flex-direction: column; align-items: center; gap: 0; line-height: 1.35; }
}
</style>
