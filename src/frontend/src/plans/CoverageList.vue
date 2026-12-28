<script setup lang="ts">
import { computed } from 'vue';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment, type BarTone } from '../components/ProgressBar.vue';
import type { RequirementGroupKind } from '../curriculum/api.js';
import { groupColour, localGroupName } from '../curriculum/present.js';
import { groupClass, type GroupId } from '../groups.js';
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
    ...split(minimum.id, minimum.credits, 'info'),
  })),
]);

const amount = (row: CoverageRow) => (row.required === null ? `${row.credits}` : `${row.credits}/${row.required}`);
const aside = (row: CoverageRow) => [row.planned ? m.value.planned(row.planned) : '', row.required === null ? m.value.noMinimum : ''].filter(Boolean).join(' · ');
const detail = (row: CoverageRow) => [`${amount(row)} ${m.value.creditsUnit}`, aside(row)].filter(Boolean).join(' · ');
</script>

<template>
  <ul class="cov-list">
    <li v-for="(row, i) in rows" :key="i" :class="row.colour && groupClass(row.colour)" :data-test="row.hook">
      <GroupGlyph v-if="row.colour" class="mark" :group="row.colour" size="xs" />
      <span class="nm" :title="row.name">{{ row.name }}</span>
      <ProgressBar v-if="row.required" class="bar" :label="row.name" :max="row.required" :value="row.credits" :segments="row.bar" :value-text="detail(row)" amount="none" />
      <span class="v" :title="detail(row)">
        <Icon v-if="row.met" name="check" size="sm" />{{ amount(row) }}<span class="sr-only">{{ ` ${m.creditsUnit}` }}<template v-if="row.met"> · {{ m.met }}</template><template v-if="aside(row)"> · {{ aside(row) }}</template></span>
      </span>
      <span v-if="row.options.length" class="note">{{ m.optionCounts(row.options) }}</span>
    </li>
  </ul>
</template>

<style scoped src="./progress-hues.css"></style>
<style scoped>
.cov-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.cov-list li { --row-colour: var(--c, var(--acc)); display: grid; grid-template-columns: 20px minmax(0, 1fr) minmax(48px, 26%) minmax(8ch, auto); gap: 4px 8px; align-items: center; min-width: 0; font-size: var(--fs-sm); break-inside: avoid; }
.mark { grid-column: 1; justify-self: center; }
.nm { grid-column: 2; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.bar { grid-column: 3; }
.v { position: relative; grid-column: 4; display: inline-flex; align-items: center; justify-content: flex-end; gap: 4px; color: var(--ink-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.v .icon { color: var(--ok); }
.note { grid-column: 2 / -1; color: var(--ink-2); }
@media print {
  .nm { overflow: visible; white-space: normal; }
}
</style>
