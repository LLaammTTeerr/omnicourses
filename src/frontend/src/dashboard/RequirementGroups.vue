<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { RouterLink } from 'vue-router';
import GroupGlyph from '../components/GroupGlyph.vue';
import ProgressBar, { type BarSegment } from '../components/ProgressBar.vue';
import { localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import { prefersReducedMotion } from '../motion.js';
import { tokenEasing, tokenMs } from '../plans/flip.js';
import Icon from '../shell/Icon.vue';
import { barTone, blocksOf, colourClass, type RowState } from './dashboard.js';
import GroupTable from './GroupTable.vue';
import GroupTip from './GroupTip.vue';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ rows: readonly RowState[]; open: ReadonlySet<string>; focus?: string | null }>();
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
const orderOf = computed(() => new Map(blocks.value.flat().map(({ row }, index) => [row.key, index])));

const nameSaysElective = (state: RowState): boolean => localGroupName(state.row, locale.lang).toLowerCase().includes(m.value.elective.toLowerCase());
const needsElectiveMark = (state: RowState): boolean => !state.row.compulsory && !nameSaysElective(state);

const tip = ref<{ state: RowState; x: number; y: number } | null>(null);
const pointAt = (state: RowState, { clientX, clientY }: PointerEvent): void => {
  tip.value = { state, x: clientX, y: clientY };
};
function enter(state: RowState, event: FocusEvent): void {
  emit('focus', state.row.key);
  const summary = event.target as HTMLElement;
  if (!summary.matches('summary:focus-visible')) return;
  const { left, bottom } = (summary.querySelector('.row-bar') ?? summary).getBoundingClientRect();
  tip.value = { state, x: left, y: bottom };
}
function slide(panel: HTMLElement, from: number, to: number): Animation | null {
  try {
    return panel.animate([{ height: `${from}px`, overflow: 'clip' }, { height: `${to}px`, overflow: 'clip' }], { duration: tokenMs('--dur-medium'), easing: tokenEasing('--ease-move') });
  } catch {
    return null;
  }
}
async function slideToggle(event: MouseEvent): Promise<void> {
  const group = (event.currentTarget as HTMLElement).parentElement as HTMLDetailsElement;
  const panel = group.querySelector<HTMLElement>('.db-spoil');
  if (!panel || prefersReducedMotion() || typeof panel.animate !== 'function') return;
  event.preventDefault();
  if (!group.open) {
    group.open = true;
    slide(panel, 0, panel.offsetHeight);
    return;
  }
  await slide(panel, panel.offsetHeight, 0)?.finished;
  group.open = false;
}
function leave(): void {
  tip.value = null;
  emit('focus', null);
}
</script>

<template>
  <section class="card flush db-groups-card" :aria-labelledby="id">
    <div class="card-head">
      <h2 :id="id" class="db-g-title">{{ m.groupsTitle }}</h2>
      <div v-if="hasTotals" class="db-legend"><span><i></i>{{ m.passed }}</span><span><i class="cur"></i>{{ m.inProgress }}</span><span><i class="left"></i>{{ m.left }}</span></div>
    </div>
    <p v-if="!hasTotals" class="db-no-totals" data-test="no-group-totals">{{ m.noGroupTotals }} <RouterLink class="link" :to="{ name: 'audit' }">{{ m.seeGroups }}</RouterLink></p>
    <div :class="['card-rows', 'db-groups', { focus }]" @mouseleave="leave" @focusout="leave" @keydown.esc="tip = null">
      <div v-for="block in blocks" :key="block[0]!.row.block" :class="{ 'db-block': block.length > 1 }">
        <template v-for="x in block" :key="x.row.key">
          <div v-if="x.row.kind === 'together'" :class="['figure-row', 'db-together', colourClass(x.row.colour), { on: focus === x.row.key }]" :data-g="x.row.key" data-test="together" :data-group="x.row.key" :style="{ '--stagger-index': orderOf.get(x.row.key) }" @mouseenter="emit('focus', x.row.key)">
            <span class="row-name">{{ m.together }}</span>
            <ProgressBar class="row-bar" :label="m.together" :max="x.row.required!" :value="x.d" :segments="barOf(x)" :value-text="m.barLabel(x.d, x.c, x.left, x.row.required!)" amount="none" @pointermove="pointAt(x, $event)" @pointerleave="tip = null" />
            <span class="figure" data-test="group-credits"><b>{{ x.d }}</b><span>/{{ x.row.required }}</span></span>
          </div>
          <details
            v-else
            :class="['db-g', colourClass(x.row.colour), { on: focus === x.row.key }]"
            :data-g="x.row.key"
            :open="open.has(x.row.key)"
            data-test="group"
            :data-group="x.row.key"
            :style="{ '--stagger-index': orderOf.get(x.row.key) }"
            @focusin="enter(x, $event)"
            @toggle="tip = null; emit('toggle', x.row.key, ($event.target as HTMLDetailsElement).open)"
            @mouseenter="emit('focus', x.row.key)"
          >
            <summary class="figure-row" @click="slideToggle">
              <GroupGlyph class="row-lead" :group="x.row.colour" size="sm" />
              <span class="row-title"><span class="row-name">{{ localGroupName(x.row, locale.lang) }}</span><span v-if="needsElectiveMark(x)" class="rule" data-test="group-rule">{{ m.elective }}</span></span>
              <ProgressBar v-if="x.row.required !== null" class="row-bar" :label="localGroupName(x.row, locale.lang)" :max="x.row.required" :value="x.d" :segments="barOf(x)" :value-text="m.barLabel(x.d, x.c, x.left, x.row.required)" amount="none" @pointermove="pointAt(x, $event)" @pointerleave="tip = null" />
              <span class="figure" data-test="group-credits"><b>{{ x.d }}</b><span v-if="x.row.required === null" class="unit">{{ ` ${m.creditUnit(x.d)}` }}</span><span v-else>/{{ x.row.required }}</span></span>
              <Icon name="down" size="sm" class="row-chevron" />
            </summary>
            <GroupTable class="db-spoil" :state="x" @course="emit('course', $event)" />
          </details>
        </template>
      </div>
    </div>
    <GroupTip v-if="tip" :state="tip.state" :x="tip.x" :y="tip.y" />
  </section>
</template>

<style scoped>
.g-none { --c: var(--ink-3); --c-soft: var(--surface-2); }
.db-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: var(--fs-sm); color: var(--ink-2); }
.db-legend span { display: inline-flex; align-items: center; gap: 8px; line-height: var(--label-line); }
.db-legend i { width: 14px; height: 14px; border-radius: var(--r-pill); background: var(--ink-2); }
.db-legend i.cur { background: repeating-linear-gradient(135deg, var(--ink-2) 0 4px, transparent 4px 8px); box-shadow: inset 0 0 0 1px var(--ink-2); }
.db-legend i.left { background: var(--surface-3); }
.db-no-totals { padding: 0 var(--inset) 8px; color: var(--ink-2); }
.db-groups { gap: 4px; --row-lead: 14px; }
.db-g, .db-together { --row-colour: var(--c); }
.row-title { grid-area: name; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-width: 0; }
.rule { padding: 1px 8px; border-radius: var(--r-xs); background: color-mix(in oklab, var(--info) 12%, var(--surface)); color: color-mix(in oklab, var(--info) 78%, var(--ink)); font-size: var(--fs-xs); font-weight: 600; white-space: nowrap; }
.db-groups .figure { display: block; text-align: right; }
.db-groups .figure > b { font: 700 var(--fs-2xl)/1 var(--display); letter-spacing: -0.02em; }
.db-groups .row-bar { --bar-height: 10px; }
.row-lead, .row-bar { transition: opacity var(--dur-small) var(--ease-out); }
.focus :is(.db-g, .db-together):not(.on) :is(.row-lead, .row-bar) { opacity: 0.3; }
.row-bar :deep(.progress-fill) { transition-delay: calc(var(--stagger-index, 0) * 40ms); }
.db-g > summary, .db-together { border-radius: var(--r-sm); }
.db-g > summary { min-height: 44px; padding-block: 4px; list-style: none; cursor: pointer; transition: background-color var(--dur-small) var(--ease-out); }
.db-g > summary::-webkit-details-marker { display: none; }
@media (hover: hover) { .db-g > summary:hover { background: var(--surface-2); } }
.db-g.on > summary, .db-together.on { background: var(--surface-2); }
.db-together .row-name { font-size: var(--fs-md); font-weight: 400; color: var(--ink-2); }
.db-block { border-radius: var(--r-sm); box-shadow: inset 0 0 0 1px var(--line); }
.db-spoil { margin: 0 0 4px; }
.db-g:not([open]) .db-spoil :deep(*) { transition: none; }
.db-g::details-content { height: auto; transition: none; }
</style>
