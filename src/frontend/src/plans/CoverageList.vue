<script setup lang="ts">
import { computed } from 'vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment, type BarTone } from '../components/ProgressBar.vue';
import type { RequirementGroupKind } from '../curriculum/api.js';
import { groupColour, localGroupName } from '../curriculum/present.js';
import type { GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { PLANNER_MESSAGES } from './messages.js';

interface CoveredGroup {
  id?: string;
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
  id?: string;
  name: string;
  creditsMin: number;
  credits: number;
  remainingCredits: number;
  met: boolean;
}
interface CoverageRow {
  hook: string;
  name: string;
  colour: GroupId | null;
  required: number | null;
  credits: number;
  planned: number;
  bar: BarSegment[];
  met: boolean;
  options: string[][];
}

const props = withDefaults(defineProps<{ groups: readonly CoveredGroup[]; minimums: readonly CoveredMinimum[]; earned?: ReadonlyMap<string, number> | null }>(), { earned: null });
const locale = useLocale();
const m = useMessages(PLANNER_MESSAGES);

function split(id: string | undefined, credits: number, tone: BarTone): Pick<CoverageRow, 'credits' | 'planned' | 'bar'> {
  const known = props.earned?.get(id ?? '');
  const earned = Math.min(known ?? 0, credits);
  return {
    credits,
    planned: known === undefined ? 0 : credits - earned,
    bar: [
      { key: 'earned', value: earned, tone },
      { key: 'planned', value: credits - earned, tone: 'planned' },
    ],
  };
}

const rows = computed<CoverageRow[]>(() => [
  ...props.groups.map((group) => {
    const colour = groupColour(group);
    return {
      hook: 'coverage-group',
      name: localGroupName(group, locale.lang),
      colour,
      required: group.requiredCredits,
      met: group.met && group.requiredCredits !== null,
      options: group.missingOptions ?? [],
      ...split(group.id, group.credits, colour),
    };
  }),
  ...props.minimums.map((minimum) => ({
    hook: 'coverage-combined',
    name: m.value.together,
    colour: null,
    required: minimum.creditsMin,
    met: minimum.met,
    options: [],
    ...split(minimum.id, minimum.credits, 'neutral'),
  })),
]);
</script>

<template>
  <ul class="cov-list">
    <li v-for="(row, i) in rows" :key="i" :data-test="row.hook">
      <span class="nm"><GroupGlyph v-if="row.colour" :group="row.colour" size="xs" /><span>{{ row.name }}</span></span>
      <span class="v">
        <Icon v-if="row.met" name="check" size="sm" />{{ m.groupCredits(row.credits, row.required) }}<span v-if="row.met" class="sr-only"> · {{ m.met }}</span>
      </span>
      <ProgressBar v-if="row.required" class="bar" :label="row.name" :max="row.required" :value="row.credits" :segments="row.bar" amount="none" />
      <span v-if="row.planned || row.required === null" class="note">{{ row.required === null ? m.noMinimum : m.planned(row.planned) }}</span>
      <span v-if="row.options.length" class="note">{{ m.optionCounts(row.options) }}</span>
    </li>
  </ul>
</template>

<style scoped>
.cov-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 16px; }
.cov-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; align-items: baseline; min-width: 0; font-size: var(--fs-sm); break-inside: avoid; }
.nm { min-width: 0; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; align-items: start; overflow-wrap: anywhere; font-weight: 500; }
.nm > :only-child { grid-column: 1 / -1; }
.v { display: inline-flex; align-items: center; gap: 4px; color: var(--ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.v .icon { color: var(--ok); }
.bar, .note { grid-column: 1 / -1; }
.note { color: var(--ink-2); font-variant-numeric: tabular-nums; }
</style>
