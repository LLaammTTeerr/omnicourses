<script setup lang="ts">
import { computed } from 'vue';
import { focusDialogOpener } from '../focus.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { AttachedIssues } from './board.js';
import { violationsIn } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';
import type { SidePanel } from './side-panel.js';

const props = defineProps<{ panel: SidePanel; attached: AttachedIssues | null; checking: boolean }>();
const emit = defineEmits<{ toggle: [panel: 'courses' | 'check'] }>();
const m = useMessages(PLANNER_MESSAGES);
const count = computed(() => violationsIn(props.attached).length);

function toggle(event: Event, panel: 'courses' | 'check'): void {
  focusDialogOpener(event);
  emit('toggle', panel);
}
</script>

<template>
  <div class="panel-toggles">
    <button class="press" type="button" :aria-expanded="panel === 'courses'" aria-controls="plan-courses" data-test="courses-toggle" @click="toggle($event, 'courses')">
      <Icon name="book" size="sm" />{{ m.coursesTab }}
    </button>
    <button class="press" type="button" :aria-expanded="panel === 'check'" aria-controls="plan-check" data-test="issues-toggle" @click="toggle($event, 'check')">
      <Icon name="audit" size="sm" />{{ m.issuesTitle }}
      <span :class="['count', { bad: count > 0 }]">
        <span v-if="attached" class="icon-label" :title="m.kindsPlural.violation(count)" data-test="issues-mini-count"><Icon :name="count ? 'alert' : 'check'" size="sm" />{{ count }}</span>
        <span v-else-if="checking" role="status" data-test="checking"><Icon name="refresh" size="sm" class="spin" /><span class="sr-only">{{ m.checking }}</span></span>
      </span>
    </button>
  </div>
</template>

<style scoped>
.panel-toggles { display: flex; gap: 4px; padding: 4px; border-radius: var(--r-sm); background: var(--surface-3); }
.panel-toggles button {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: var(--control-row); padding: 0 12px; border: 0; border-radius: var(--r-xs); background: none;
  color: var(--ink-2); font: inherit; font-size: var(--fs-md); font-weight: 600; white-space: nowrap; cursor: pointer;
}
.panel-toggles button[aria-expanded='true'] { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-sm); }
.panel-toggles button:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
.count { display: inline-flex; align-items: center; min-width: calc(20px + 2ch); font-variant-numeric: tabular-nums; color: var(--ink-3); }
.count .icon-label { gap: 4px; }
.count.bad { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
@media (hover: hover) { .panel-toggles button:hover { color: var(--ink); } }
@media (max-width: 620px) {
  .panel-toggles { flex: 1; }
  .panel-toggles button { flex: 1 1 auto; min-height: 40px; padding-inline: 8px; }
}
</style>
