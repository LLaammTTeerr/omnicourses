<script lang="ts">
export interface GpaPoint {
  index: number;
  label: string;
  value: number;
}
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { scaleOf, SPARK, sparkPoints } from './dashboard.js';

const props = defineProps<{ points: readonly GpaPoint[]; selected?: number | null }>();
const emit = defineEmits<{ pick: [index: number] }>();

const SCALE_MARGIN = 0.5;
const WIDTH = SPARK.width + 2 * SPARK.bleed;

const plotted = computed(() => {
  const values = props.points.map(({ value }) => value);
  const [low, high] = scaleOf(values, SCALE_MARGIN);
  return sparkPoints(values, low, high).map((place, n) => ({ ...place, ...props.points[n]! }));
});
const line = computed(() => plotted.value.map(({ x, y }) => `${x},${y}`).join(' '));
</script>

<template>
  <svg class="db-spark" :width="WIDTH" :height="SPARK.height" :viewBox="`-${SPARK.bleed} 0 ${WIDTH} ${SPARK.height}`" aria-hidden="true">
    <polyline :points="line" />
    <g v-for="point in plotted" :key="point.index" :class="{ on: point.index === selected }" :data-point="point.index" :title="point.label" @click="emit('pick', point.index)">
      <circle class="hit" :cx="point.x" :cy="point.y" :r="SPARK.hit" />
      <circle class="dot" :cx="point.x" :cy="point.y" :r="point.index === selected ? SPARK.dotOn : SPARK.dot" />
    </g>
  </svg>
</template>

<style scoped>
.db-spark { display: block; flex: none; }
polyline { fill: none; stroke: var(--info); stroke-width: 1.8; stroke-linejoin: round; stroke-linecap: round; }
g { cursor: pointer; }
.hit { fill: transparent; }
.dot { fill: var(--surface); stroke: var(--info); stroke-width: 1.6; transition: fill var(--dur-small) var(--ease-out); }
.on .dot { fill: var(--info); }
@media (hover: hover) { g:hover .dot { fill: var(--info); } }
</style>
