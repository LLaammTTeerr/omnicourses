<script setup lang="ts">
import { computed } from 'vue';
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
</script>

<template>
  <div class="panel-toggles">
    <button
      :class="['btn', { primary: panel !== 'courses' }]"
      type="button"
      :aria-expanded="panel === 'courses'"
      aria-controls="plan-courses"
      data-test="courses-toggle"
      @click="emit('toggle', 'courses')"
    >
      <Icon name="plus" size="sm" />{{ m.addCourses }}
    </button>
    <button
      class="btn"
      type="button"
      :aria-expanded="panel === 'check'"
      aria-controls="plan-check"
      data-test="issues-toggle"
      @click="emit('toggle', 'check')"
    >
      <Icon name="audit" size="sm" />{{ m.issuesTitle }}
      <span v-if="attached" :class="['count', { bad: count > 0 }]" :title="m.kindsPlural.violation(count)" data-test="issues-mini-count"><Icon v-if="count" name="alert" size="sm" />{{ count }}</span>
      <span v-else-if="checking" role="status" data-test="checking"><Icon name="refresh" size="sm" class="spin" /><span class="sr-only">{{ m.checking }}</span></span>
    </button>
  </div>
</template>

<style scoped>
.panel-toggles { display: flex; gap: 8px; }
.btn[aria-expanded='true'] { background: var(--surface-3); border-color: transparent; box-shadow: none; }
.count { display: inline-flex; align-items: center; gap: 4px; min-width: 1ch; font-variant-numeric: tabular-nums; color: var(--ink-3); }
.count.bad { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
@media (max-width: 620px) { .panel-toggles { width: 100%; } .panel-toggles .btn { flex: 1; } }
</style>
