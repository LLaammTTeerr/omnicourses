<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { PlanIssue } from './api.js';
import CapMeter from './CapMeter.vue';
import { BAR_CODES, KIND_STYLE, type CapState, type Meter } from './issue-view.js';
import LoadFigure, { type LoadShown } from './LoadFigure.vue';
import { PLANNER_MESSAGES } from './messages.js';

const props = withDefaults(
  defineProps<{
    headingId: string;
    name: string;
    when: string;
    summer: boolean;
    current?: boolean;
    load: LoadShown | null;
    meter: Meter | null;
    cap: CapState;
    issues: readonly Pick<PlanIssue, 'code' | 'kind'>[];
    loadHook?: string;
  }>(),
  { loadHook: 'load' },
);
defineSlots<{ default?(): unknown }>();
const m = useMessages(PLANNER_MESSAGES);

const words = computed(() => {
  const outside = props.cap === 'over' ? (['load_above_maximum'] as const) : props.cap === 'under' ? (['load_below_minimum'] as const) : [];
  return [...outside.map((code) => m.value.loadWord[code]), ...props.issues.filter(({ code }) => !BAR_CODES.has(code)).map(({ code }) => m.value.issueTitle[code])];
});
const look = computed(() => {
  if (props.cap === 'over') return KIND_STYLE.violation;
  if (props.cap === 'under') return KIND_STYLE.flag;
  return KIND_STYLE[props.issues.find(({ code }) => !BAR_CODES.has(code))?.kind ?? 'unknown'];
});
</script>

<template>
  <header class="term-head">
    <h3 :id="headingId" tabindex="-1" :title="when">{{ name }}</h3>
    <span class="mark">
      <span v-if="current" class="chip" data-test="current"><Icon name="clock" size="sm" />{{ m.current }}</span>
      <span v-else-if="summer" class="chip">{{ m.summerShort }}</span>
    </span>
    <span class="status-word" aria-hidden="true">
      <span v-if="words.length" :class="['icon-label', look.tone]" :title="words.join('\n')" data-test="term-status"><Icon :name="look.icon" size="sm" /><span class="word">{{ words[0] }}{{ words.length > 1 ? ` +${words.length - 1}` : '' }}</span></span>
    </span>
    <p class="load" :data-test="load ? loadHook : undefined" :title="load?.caps"><LoadFigure v-if="load" :load="load" /></p>
    <div class="load-bar"><CapMeter v-if="meter" :meter="meter" :cap="cap" :label="name" :class="{ preview: !!load?.delta }" /></div>
    <small class="sr-only" data-test="when">{{ when }}</small>
    <slot />
  </header>
</template>

<style scoped>
.term-head {
  position: relative; display: grid; grid-template: 'name mark status load' 26px 'bar bar bar bar' 8px / auto auto minmax(0, 1fr) minmax(112px, auto);
  align-items: center; gap: 8px 12px; padding: 0 4px;
}
h3 { grid-area: name; min-width: 0; font-size: var(--fs-body); font-weight: 600; white-space: nowrap; }
.mark { grid-area: mark; display: flex; }
.status-word { grid-area: status; min-width: 0; display: flex; justify-content: flex-end; font-size: var(--fs-sm); font-weight: 600; }
.icon-label { min-width: 0; max-width: 100%; color: var(--ink-2); }
.icon-label.bad { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.icon-label.warn { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.icon-label .icon { flex: none; }
.word { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.load { grid-area: load; display: flex; flex-direction: row-reverse; gap: 8px; margin: 0; font-size: var(--fs-sm); color: var(--ink-2); white-space: nowrap; font-variant-numeric: tabular-nums; }
.load-bar { grid-area: bar; height: 8px; border-radius: var(--r-pill); background: var(--surface-3); }
.load-bar > .cap { opacity: var(--meter-opacity, 1); }
@container board (max-width: 460px) {
  .term-head { grid-template: 'name name load' 26px 'mark status status' 26px 'bar bar bar' 8px / auto minmax(0, 1fr) minmax(136px, auto); }
}
</style>
