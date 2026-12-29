<script setup lang="ts">
import { computed } from 'vue';
import ProgressBar, { type BarSegment, type BarTone } from '../components/ProgressBar.vue';
import { useMessages } from '../locale.js';
import type { CapState, Meter } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';

const CAP_TONE: Record<CapState, BarTone> = { ok: 'info', under: 'warn', over: 'bad', '': 'info' };

const props = defineProps<{ meter: Meter; cap: CapState; label: string }>();
const m = useMessages(PLANNER_MESSAGES);
const segments = computed<BarSegment[]>(() => [
  { key: 'kept', value: props.meter.kept, tone: CAP_TONE[props.cap] },
  { key: 'added', value: props.meter.added, tone: props.cap === 'over' ? 'bad' : 'planned' },
]);
</script>

<template>
  <ProgressBar
    :class="['cap', cap]"
    :label="label"
    :max="meter.max"
    :value="meter.credits"
    :segments="segments"
    :target="meter.min ?? undefined"
    :target-label="meter.min === null ? undefined : m.minimum(meter.min)"
    amount="none"
  />
</template>

<style scoped src="./progress-hues.css"></style>
<style scoped>
.under { --row-colour: var(--warn); }
@media (forced-colors: none) {
  .cap :deep(.progress-target) { background: var(--ink-3); }
}
</style>
