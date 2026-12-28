<script setup lang="ts">
import ProgressBar from '../components/ProgressBar.vue';
import type { RequirementGroupKind } from '../curriculum/api.js';
import { groupColour, localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { PLANNER_MESSAGES } from './messages.js';

interface CoveredGroup {
  name: string;
  nameEn: string | null;
  kind: RequirementGroupKind;
  requiredCredits: number | null;
  credits: number;
  remainingCredits: number | null;
  missingOptions?: string[][];
  met: boolean;
}
interface CoveredMinimum {
  name: string;
  creditsMin: number;
  credits: number;
  remainingCredits: number;
  met: boolean;
}

defineProps<{ groups: readonly CoveredGroup[]; minimums: readonly CoveredMinimum[] }>();
const locale = useLocale();
const m = useMessages(PLANNER_MESSAGES);
</script>

<template>
  <ul class="cov-list">
    <li v-for="(group, i) in groups" :key="`g-${i}`" :class="{ short: !group.met }" data-test="coverage-group">
      <span class="nm">{{ localGroupName(group, locale.lang) }}</span>
      <span class="v">
        <Icon v-if="group.met" name="check" size="sm" />{{ m.groupCredits(group.credits, group.requiredCredits) }}<span v-if="group.met" class="sr-only"> · {{ m.met }}</span>
      </span>
      <ProgressBar v-if="group.requiredCredits" class="bar" :label="localGroupName(group, locale.lang)" :max="group.requiredCredits" :value="group.credits" :tone="groupColour(group)" amount="none" />
      <span v-if="group.missingOptions?.length" class="options">{{ m.completeOption(group.missingOptions) }}</span>
    </li>
    <li v-for="(minimum, i) in minimums" :key="`m-${i}`" :class="{ short: !minimum.met }" data-test="coverage-combined">
      <span class="nm">{{ minimum.name }}</span>
      <span class="v">
        <Icon v-if="minimum.met" name="check" size="sm" />{{ m.groupCredits(minimum.credits, minimum.creditsMin) }}<span v-if="minimum.met" class="sr-only"> · {{ m.met }}</span>
      </span>
      <ProgressBar class="bar" :label="minimum.name" :max="minimum.creditsMin" :value="minimum.credits" amount="none" />
    </li>
  </ul>
</template>

<style scoped>
.cov-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
.cov-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: baseline; min-width: 0; font-size: var(--fs-sm); break-inside: avoid; }
.nm { min-width: 0; overflow-wrap: anywhere; font-weight: 500; }
.v { display: inline-flex; align-items: center; gap: 4px; color: var(--ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.v .icon { color: var(--ok); }
.bar, .options { grid-column: 1 / -1; }
.options { color: var(--ink-2); }
</style>
