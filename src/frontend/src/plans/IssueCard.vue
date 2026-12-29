<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { REGULATION_URL } from '../shell/messages.js';
import type { PlanIssue } from './api.js';
import { clause, KIND_STYLE } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';

const props = defineProps<{
  issue: Pick<PlanIssue, 'code' | 'kind' | 'citation'>;
  text: string;
  place: string | null;
  icon?: IconName;
}>();
const m = useMessages(PLANNER_MESSAGES);
const article = computed(() => clause(props.issue.citation));
</script>

<template>
  <li :class="['vitem', issue.kind]">
    <span class="ic" aria-hidden="true"><Icon :name="icon ?? KIND_STYLE[issue.kind].icon" size="sm" /></span>
    <div>
      <b><span class="sr-only">{{ m.kinds[issue.kind] }}: </span>{{ m.issueTitle[issue.code] }}</b>
      <p data-test="issue-text">{{ text }}</p>
      <div class="vfoot">
        <span v-if="place">{{ place }}</span>
        <a v-if="article" class="link ref" :href="REGULATION_URL" target="_blank" rel="noopener noreferrer" :title="m.sourceTitle(issue.citation)" data-test="citation"
          ><span>{{ m.seeRule }}</span><span class="sr-only">: {{ issue.citation }}</span><Icon name="external" size="sm" /></a
        >
        <span v-else class="cited" data-test="citation">{{ issue.citation }}</span>
      </div>
      <div v-if="$slots.default" class="vacts"><slot /></div>
    </div>
  </li>
</template>

<style scoped>
.vitem { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; padding: 16px 0; border-top: 1px solid var(--line); break-inside: avoid; }
.vitem .ic { display: grid; place-items: center; width: 24px; height: 24px; color: var(--bad); }
.vitem.flag .ic { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.vitem.gone .ic { color: var(--ok); }
.vitem b { display: block; font-size: var(--fs-md); font-weight: 600; line-height: 24px; }
.vitem.gone b { color: var(--ink-2); text-decoration: line-through; }
.vitem p { margin: 4px 0 0; font-size: var(--fs-sm); color: var(--ink-2); overflow-wrap: anywhere; }
.vfoot { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-top: 4px; font-size: var(--fs-sm); color: var(--ink-3); }
.ref { display: inline-flex; align-items: center; gap: 4px; }
.cited { min-width: 0; overflow-wrap: anywhere; }
.vacts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
</style>
