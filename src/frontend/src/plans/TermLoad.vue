<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import CapMeter from './CapMeter.vue';
import type { CapState, Meter } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';

const props = withDefaults(
  defineProps<{ load: { atLeast: boolean; caps: string; credits: number; max: number | null; delta?: number }; meter: Meter | null; cap: CapState; label: string; hook?: string }>(),
  { hook: 'load' },
);
const m = useMessages(PLANNER_MESSAGES);
const outside = computed(() => (props.cap === 'under' ? m.value.issueTitle.load_below_minimum : props.cap === 'over' ? m.value.issueTitle.load_above_maximum : null));
</script>

<template>
  <div class="term-load" :class="cap">
    <div class="tload">
      <p :title="outside ?? load.caps" :data-test="hook">
        <Icon v-if="outside" :name="cap === 'over' ? 'alert' : 'info'" size="sm" />
        <span><template v-if="load.atLeast">{{ `${m.atLeast} ` }}</template><b>{{ load.credits }}</b>{{ m.ofCap(load.max) }}<span class="sr-only">{{ ` · ${load.caps}` }}</span></span>
        <span v-if="load.delta" class="delta" data-test="load-delta">{{ load.delta > 0 ? '+' : '−' }}{{ Math.abs(load.delta) }}</span>
      </p>
      <span v-if="meter?.min && !load.delta" class="floor" aria-hidden="true">{{ m.minimum(meter.min) }}</span>
    </div>
    <CapMeter v-if="meter" :meter="meter" :cap="cap" :label="label" :class="{ preview: !!load.delta }" />
  </div>
</template>

<style scoped>
.term-load { display: grid; gap: 8px; }
.tload, .tload p { display: flex; align-items: center; gap: 4px; margin: 0; }
.tload p { flex: 1; }
.tload { font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.term-load > .cap { opacity: var(--meter-opacity, 1); }
.tload b { font-weight: 600; color: var(--ink); }
.under .tload .icon { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.over .tload .icon { color: var(--bad); }
.delta { margin-left: auto; }
.delta { font-weight: 600; color: var(--ink-2); }
</style>
