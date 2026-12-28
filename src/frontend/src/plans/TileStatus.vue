<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { PlanIssue } from './api.js';
import { KIND_STYLE } from './issue-view.js';
import { PLANNER_MESSAGES } from './messages.js';

const props = defineProps<{ issues: readonly Pick<PlanIssue, 'code' | 'kind'>[] }>();
const m = useMessages(PLANNER_MESSAGES);
const first = computed(() => props.issues[0]);
</script>

<template>
  <span class="tile-status">
    <template v-if="first">
      <span :class="['chip', KIND_STYLE[first.kind].tone]" :title="m.issueTitle[first.code]" data-test="tile-warning">
        <Icon :name="KIND_STYLE[first.kind].icon" size="sm" /><span class="warning-text">{{ m.issueTitle[first.code] }}</span>
      </span>
      <span v-if="issues.length > 1" class="more">+{{ issues.length - 1 }}</span>
    </template>
    <slot v-else />
  </span>
</template>

<style scoped>
.tile-status { display: flex; align-items: center; gap: 4px; min-width: 0; max-width: 100%; min-height: 24px; font-size: var(--fs-sm); color: var(--ink-3); }
.chip { min-width: 0; }
.chip .icon { flex: none; }
.warning-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.more { flex: none; font-variant-numeric: tabular-nums; }
</style>
