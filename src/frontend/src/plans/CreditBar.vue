<script setup lang="ts">
import { computed } from 'vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { useMessages } from '../locale.js';
import type { PlanIssues } from './api.js';
import { PLANNER_MESSAGES } from './messages.js';

const props = defineProps<{ coverage: Pick<PlanIssues['coverage'], 'totalRequired' | 'totalCredits' | 'totalRemaining'>; earned: number | null }>();
const m = useMessages(PLANNER_MESSAGES);
const earnedShown = computed(() => Math.min(props.earned ?? 0, props.coverage.totalCredits));
const planned = computed(() => props.coverage.totalCredits - earnedShown.value);
const segments = computed<BarSegment[]>(() => [
  { key: 'earned', value: earnedShown.value, tone: 'info', text: m.value.earned(earnedShown.value) },
  { key: 'planned', value: planned.value, tone: 'planned', text: props.earned === null ? m.value.earnedOrPlanned(planned.value) : m.value.planned(planned.value) },
]);
</script>

<template>
  <div class="credits">
    <ProgressBar v-if="coverage.totalRequired" :label="m.creditsLabel" :max="coverage.totalRequired" :value="coverage.totalCredits" :segments="segments" size="large" amount="none" />
    <div class="legend">
      <span class="counted">{{ m.creditsLabel }}</span>
      <ul>
        <li v-if="earnedShown > 0" class="earned">{{ m.earned(earnedShown) }}</li>
        <li v-if="planned > 0" class="planned">{{ earned === null ? m.earnedOrPlanned(planned) : m.planned(planned) }}</li>
        <li v-if="coverage.totalRemaining" class="missing">{{ m.missing(coverage.totalRemaining) }}</li>
      </ul>
    </div>
  </div>
</template>

<style scoped src="./progress-hues.css"></style>
<style scoped>
.credits { display: grid; gap: 8px; min-width: 0; }
.legend, .legend ul { display: flex; flex-wrap: wrap; gap: 0 16px; margin: 0; padding: 0; list-style: none; }
.legend { min-height: 1.5em; font-size: var(--fs-sm); line-height: 1.5; color: var(--ink-2); font-variant-numeric: tabular-nums; }
.counted { color: var(--ink); }
.legend li { display: inline-flex; align-items: center; gap: 8px; }
.legend li::before { content: ''; flex: none; width: 14px; height: 14px; border-radius: var(--r-pill); background: var(--surface-3); box-shadow: inset 0 0 0 1px var(--edge-strong); }
.legend .earned::before { background: var(--acc); box-shadow: none; }
.legend .planned::before { background: repeating-linear-gradient(135deg, var(--acc) 0 4px, transparent 4px 8px); box-shadow: inset 0 0 0 1px var(--acc); }
@media (max-width: 620px) {
  .credits { gap: 4px; }
  .legend { min-height: 3em; }
  .legend .counted { flex-basis: 100%; }
  .legend, .legend ul { column-gap: 12px; }
  .legend li { gap: 4px; }
}
</style>
