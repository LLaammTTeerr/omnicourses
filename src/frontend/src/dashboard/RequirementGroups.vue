<script setup lang="ts">
import { computed, useId } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { TermKind } from '../audit/api.js';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { Term } from '../terms.js';
import { barTone, blocksOf, colourClass, type RowState } from './dashboard.js';
import GroupTable from './GroupTable.vue';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ rows: readonly RowState[]; open: ReadonlySet<string>; focus?: string | null; kindOf: (term: Term) => TermKind | null; plannerTo: RouteLocationRaw }>();
const emit = defineEmits<{ toggle: [key: string, open: boolean]; focus: [key: string | null]; course: [code: string] }>();
const id = useId();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);

const hasTotals = computed(() => props.rows.some(({ row }) => row.required !== null));
const blocks = computed(() => blocksOf(props.rows));
const barOf = ({ row, d, c }: RowState): BarSegment[] => [
  { key: 'passed', value: d, tone: barTone(row.colour) },
  { key: 'in-progress', value: c, tone: 'planned' },
];
</script>

<template>
  <section class="card flush db-groups-card" :aria-labelledby="id">
    <div class="card-head">
      <h2 :id="id" class="db-g-title">{{ m.groupsTitle }}</h2>
      <div v-if="hasTotals" class="db-legend"><span><i></i>{{ m.passed }}</span><span><i class="cur"></i>{{ m.inProgress }}</span><span><i class="left"></i>{{ m.left }}</span></div>
    </div>
    <p v-if="!hasTotals" class="db-no-totals" data-test="no-group-totals">{{ m.noGroupTotals }} <RouterLink class="link" :to="{ name: 'audit' }">{{ m.seeGroups }}</RouterLink></p>
    <div class="card-rows db-groups" @mouseleave="emit('focus', null)">
      <div v-for="block in blocks" :key="block[0]!.row.block" :class="{ 'db-block': block.length > 1 }">
        <template v-for="x in block" :key="x.row.key">
          <div v-if="x.row.kind === 'together'" :class="['figure-row', 'db-together', colourClass(x.row.colour), { on: focus === x.row.key }]" :data-g="x.row.key" data-test="together" :data-group="x.row.key" @mouseenter="emit('focus', x.row.key)">
            <span class="row-name">{{ m.together }}</span>
            <ProgressBar class="row-bar" :label="m.together" :max="x.row.required!" :value="x.d" :segments="barOf(x)" :value-text="m.barLabel(x.d, x.c, x.left, x.row.required!)" amount="none" />
            <span class="figure" data-test="group-credits"><b>{{ x.d }}</b><span>/{{ x.row.required }}</span></span>
          </div>
          <details
            v-else
            :class="['db-g', colourClass(x.row.colour), { on: focus === x.row.key }]"
            :data-g="x.row.key"
            :open="open.has(x.row.key)"
            data-test="group"
            :data-group="x.row.key"
            @toggle="emit('toggle', x.row.key, ($event.target as HTMLDetailsElement).open)"
            @mouseenter="emit('focus', x.row.key)"
          >
            <summary class="figure-row">
              <GroupGlyph class="row-lead" :group="x.row.colour" size="sm" />
              <span class="row-name">{{ localGroupName(x.row, locale.lang) }}</span>
              <ProgressBar v-if="x.row.required !== null" class="row-bar" :label="localGroupName(x.row, locale.lang)" :max="x.row.required" :value="x.d" :segments="barOf(x)" :value-text="m.barLabel(x.d, x.c, x.left, x.row.required)" amount="none" />
              <span class="figure" data-test="group-credits"><b>{{ x.d }}</b><span v-if="x.row.required === null" class="unit">{{ ` ${m.creditUnit}` }}</span><span v-else>/{{ x.row.required }}</span></span>
              <Icon name="down" size="sm" class="row-chevron" />
            </summary>
            <GroupTable class="db-spoil" :state="x" :kind-of="kindOf" :planner-to="plannerTo" @course="emit('course', $event)" />
          </details>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.g-none { --c: var(--ink-3); --c-soft: var(--surface-2); }
.db-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: var(--fs-sm); color: var(--ink-2); }
.db-legend span { display: inline-flex; align-items: center; gap: 8px; line-height: var(--label-line); }
.db-legend i { width: 14px; height: 8px; border-radius: 2px; background: var(--ink-2); }
.db-legend i.cur { background: var(--edge-strong); }
.db-legend i.left { background: var(--surface-3); }
.db-no-totals { padding: 0 var(--inset) 8px; color: var(--ink-2); }
.db-groups { gap: 4px; }
.db-g > summary, .db-together { border-radius: var(--r-sm); }
.db-g > summary { list-style: none; cursor: pointer; transition: background-color var(--dur-small) var(--ease-out); }
.db-g > summary::-webkit-details-marker { display: none; }
@media (hover: hover) { .db-g > summary:hover { background: var(--surface-2); } }
.db-g.on > summary, .db-together.on { background: var(--c-soft); }
.db-together .row-name { font-size: var(--fs-md); font-weight: 400; color: var(--ink-2); }
.db-block { border-radius: var(--r-sm); box-shadow: inset 0 0 0 1px var(--line); }
.db-spoil { margin: 4px var(--row-pad) 12px; }
.db-g:not([open]) .db-spoil :deep(*) { transition: none; }
@supports (interpolate-size: allow-keywords) {
  .db-g { interpolate-size: allow-keywords; }
  .db-g::details-content { height: 0; overflow: clip; transition: height var(--dur-medium) var(--ease-move), content-visibility var(--dur-medium) allow-discrete; }
  .db-g[open]::details-content { height: auto; }
}
@media (max-width: 760px) { .db-spoil { margin-inline: 4px; } }
</style>
