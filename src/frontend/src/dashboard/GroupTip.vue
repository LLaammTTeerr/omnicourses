<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import { colourClass, type RowState } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ state: RowState; x: number; y: number }>();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);

const OFFSET = 16;
const EDGE = 8;

const tip = ref<HTMLElement | null>(null);
const place = ref({ x: 0, y: 0 });

const beside = (at: number, size: number, limit: number): number => Math.max(EDGE, at + OFFSET + size > limit - EDGE ? at - size - OFFSET : at + OFFSET);

watch(
  () => [props.x, props.y, props.state.row.key],
  async () => {
    await nextTick();
    const { offsetWidth, offsetHeight } = tip.value ?? { offsetWidth: 0, offsetHeight: 0 };
    place.value = { x: beside(props.x, offsetWidth, innerWidth), y: beside(props.y, offsetHeight, innerHeight) };
  },
  { immediate: true },
);
</script>

<template>
  <Teleport to="body">
    <div ref="tip" class="db-tip show" role="tooltip" :style="{ transform: `translate(${place.x}px,${place.y}px)` }">
      <div :class="colourClass(state.row.colour)">
        <b><i></i>{{ state.row.kind === 'together' ? m.together : localGroupName(state.row, locale.lang) }}</b>
        <p><span>{{ m.passed }}</span><span>{{ m.credits(state.d) }}</span></p>
        <p v-if="state.c"><span>{{ m.inProgress }}</span><span>{{ m.credits(state.c) }}</span></p>
        <p v-if="state.row.required !== null"><span>{{ m.left }}</span><span>{{ state.left === null ? '—' : m.credits(state.left) }}</span></p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.g-none { --c: var(--ink-3); }
.db-tip { position: fixed; left: 0; top: 0; z-index: 80; pointer-events: none; min-width: 190px; max-width: min(320px, calc(100vw - 16px)); padding: 12px; border-radius: var(--r-sm); background: var(--ink); color: var(--on-ink); font-size: var(--fs-sm); box-shadow: var(--shadow-lg); }
.db-tip b { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.db-tip i { flex: none; width: 10px; height: 10px; border-radius: var(--r-pill); background: var(--c); }
.db-tip p { display: flex; justify-content: space-between; gap: 16px; }
.db-tip p span:last-child { font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
