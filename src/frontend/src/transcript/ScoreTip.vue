<script lang="ts">
import type { GroupId } from '../groups.js';

export interface TipContent {
  title: string;
  colour?: GroupId | null;
  lines: readonly { label: string; value: string }[];
}
export interface TipAt extends TipContent {
  x: number;
  y: number;
}
</script>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import GroupGlyph from '../components/GroupGlyph.vue';

const OFFSET = 16;
const EDGE = 8;

const props = defineProps<{ tip: TipAt }>();
const box = ref<HTMLElement | null>(null);
const place = ref({ x: 0, y: 0 });
const beside = (at: number, size: number, limit: number): number => Math.max(EDGE, at + OFFSET + size > limit - EDGE ? at - size - OFFSET : at + OFFSET);

watch(
  () => props.tip,
  async ({ x, y }) => {
    await nextTick();
    const { offsetWidth, offsetHeight } = box.value ?? { offsetWidth: 0, offsetHeight: 0 };
    place.value = { x: beside(x, offsetWidth, innerWidth), y: beside(y, offsetHeight, innerHeight) };
  },
  { immediate: true },
);
</script>

<template>
  <Teleport to="body">
    <div ref="box" class="score-tip" role="tooltip" data-test="score-tip" :style="{ transform: `translate(${place.x}px,${place.y}px)` }">
      <b><GroupGlyph v-if="tip.colour" :group="tip.colour" size="xs" />{{ tip.title }}</b>
      <p v-for="line in tip.lines" :key="line.label"><span>{{ line.label }}</span><span>{{ line.value }}</span></p>
    </div>
  </Teleport>
</template>

<style scoped>
.score-tip { position: fixed; top: 0; left: 0; z-index: 80; min-width: 190px; max-width: min(320px, calc(100vw - 16px)); padding: 12px; border-radius: var(--r-sm); background: var(--ink); color: var(--on-ink); font-size: var(--fs-sm); box-shadow: var(--shadow-lg); pointer-events: none; }
b { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
p { display: flex; justify-content: space-between; gap: 16px; }
p span:last-child { font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
</style>
