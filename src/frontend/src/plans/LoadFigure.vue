<script lang="ts">
export interface LoadShown {
  atLeast: boolean;
  caps: string;
  credits: number;
  max: number | null;
  delta?: number;
}
</script>

<script setup lang="ts">
import { useMessages } from '../locale.js';
import { PLANNER_MESSAGES } from './messages.js';

defineProps<{ load: LoadShown }>();
const m = useMessages(PLANNER_MESSAGES);
</script>

<template>
  <span><template v-if="load.atLeast">{{ `${m.atLeast} ` }}</template><b>{{ load.credits }}</b>{{ m.ofCap(load.max) }}<span class="sr-only">{{ ` · ${load.caps}` }}</span></span>
  <span v-if="load.delta" class="delta" data-test="load-delta">{{ load.delta > 0 ? '+' : '−' }}{{ Math.abs(load.delta) }}</span>
</template>

<style scoped>
b { font-weight: 600; color: var(--ink); }
.delta { font-weight: 600; color: var(--ink-2); }
</style>
