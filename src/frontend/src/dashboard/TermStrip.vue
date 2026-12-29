<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue';
import { RouterLink, type RouteLocationRaw } from 'vue-router';
import type { TermKind } from '../audit/api.js';
import { formatAverage } from '../audit/present.js';
import { vEdgeFade } from '../components/edge-fade.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { termKey, type Term } from '../terms.js';
import { termShort, type CellState, type Colour, type StripTerm } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ terms: readonly StripTerm[]; selected?: number | null; groupNames: ReadonlyMap<Colour, string>; kindOf: (term: Term) => TermKind | null; plannerTo: RouteLocationRaw }>();
const emit = defineEmits<{ pick: [index: number] }>();
const id = useId();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);

const CELL_STATUS: Record<CellState, 'passed' | 'failed' | 'inProgress' | 'planned'> = { done: 'passed', fail: 'failed', cur: 'inProgress', todo: 'planned' };
const CELL_STATES = Object.keys(CELL_STATUS) as CellState[];

const labelOf = ({ term, now }: StripTerm): string => termShort(term, props.kindOf(term), locale.lang) + (now ? m.value.now : '');
const amountOf = ({ cells, credits }: StripTerm): string => (cells.length ? m.value.credits(credits) : m.value.nothingPlanned);
function figuresOf(term: StripTerm): string {
  const figures = [labelOf(term), term.average === null ? null : m.value.gpaOf(formatAverage(term.average, locale.lang)), amountOf(term)].filter(Boolean).join(' · ');
  return [figures, ...term.cells.map((cell) => (cell.code ? m.value.cellTitle(cell.code, cell.name, cell.credits) : `${m.value.slot} · ${m.value.credits(cell.credits)}`))].join('\n');
}

const opensPlanner = ({ index }: StripTerm): boolean => index === null;
const pickByMouse = (event: PointerEvent, term: StripTerm): void => {
  if (event.pointerType === 'mouse' && term.index !== null && term.index !== props.selected) emit('pick', term.index);
};

const box = ref<HTMLElement | null>(null);
watch([box, () => props.terms.length], async ([strip]) => {
  await nextTick();
  const now = strip?.querySelector<HTMLElement>('.now');
  if (strip && now) strip.scrollLeft = now.offsetLeft - strip.offsetLeft - (strip.clientWidth - now.offsetWidth) / 2;
}, { flush: 'post' });
</script>

<template>
  <section class="card flush db-terms-card" :aria-labelledby="id">
    <div class="card-head"><h2 :id="id">{{ m.byTerm }}</h2></div>
    <div class="db-terms-wrap">
      <div ref="box" v-edge-fade class="db-terms" data-test="terms">
        <component
          :is="opensPlanner(term) ? RouterLink : 'button'"
          v-for="term in terms"
          :key="termKey(term.term)"
          :class="['db-term', { now: term.now, sel: term.index !== null && term.index === selected }]"
          v-bind="opensPlanner(term) ? { to: plannerTo } : { type: 'button', 'aria-pressed': term.index === selected, 'data-term': term.index }"
          :title="figuresOf(term)"
          @click="!opensPlanner(term) && emit('pick', term.index!)"
          @pointerenter="pickByMouse($event, term)"
        >
          <span class="cells">
            <template v-for="(cell, n) in term.cells" :key="n"><i v-for="unit in cell.credits" :key="unit" :class="[`g-${cell.colour}`, cell.state]" :data-code="cell.code || undefined"></i></template>
          </span>
          <span class="lb">{{ labelOf(term) }}</span>{{ ' ' }}<span class="amount">{{ amountOf(term) }}</span>
          <span v-if="term.cells.length" class="forced-colours-label term-course-labels">
            <span v-for="(cell, n) in term.cells" :key="n">{{ cell.code || m.slot }} · {{ m[CELL_STATUS[cell.state]] }}<template v-if="cell.colour !== 'none'"> · {{ groupNames.get(cell.colour) }}</template></span>
          </span>
        </component>
        <RouterLink class="db-term grad" :to="{ name: 'audit' }"><span class="cells"><Icon name="cap" /></span><span class="lb">{{ m.graduation }}</span><span class="amount" aria-hidden="true">&nbsp;</span></RouterLink>
      </div>
      <div class="db-terms-key">
        <span v-for="state in CELL_STATES" :key="state"><i :class="state"></i>{{ m[CELL_STATUS[state]] }}</span>
        <span><i class="outside"></i>{{ m.outside }}</span>
      </div>
    </div>
  </section>
</template>

<style scoped>
.g-none { --c: var(--ink-3); }
.db-terms-wrap { padding: 0 var(--inset) 18px; }
.db-terms { display: flex; gap: 4px; margin-inline: -8px; overflow-x: auto; padding: 4px 0 8px; }
.db-term { flex: 1 0 auto; display: grid; grid-template-rows: 1fr auto auto; gap: 4px; padding: 8px; border: 0; border-radius: var(--r-sm); background: none; font: inherit; text-align: left; text-decoration: none; color: var(--ink-2); cursor: pointer; transition: background-color var(--dur-small) var(--ease-out); }
@media (hover: hover) { .db-term:hover { background: var(--surface-2); } }
.db-term.sel:not(:focus-visible) { outline: 2px solid var(--info); outline-offset: -2px; }
.cells { display: grid; grid-template-columns: repeat(5, 11px); grid-auto-rows: 11px; gap: 4px; align-content: start; min-height: 72px; }
.cells i { border-radius: 2px; background: var(--c); }
.cells i.g-none { background: transparent; box-shadow: inset 0 0 0 1px var(--ink-3); }
.cells i.cur { background: repeating-linear-gradient(135deg, var(--c) 0 2.2px, transparent 2.2px 4px); box-shadow: inset 0 0 0 1px var(--c); }
.cells i.todo { background: color-mix(in oklab, var(--c) 24%, var(--surface)); }
.cells i.fail { background: transparent; box-shadow: inset 0 0 0 2px var(--bad); }
.lb { font-size: var(--fs-sm); font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.amount { font-size: var(--fs-sm); font-variant-numeric: tabular-nums; }
.grad .cells { place-items: start; color: var(--info); }
.db-terms-key { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 8px; font-size: var(--fs-sm); color: var(--ink-2); }
.db-terms-key span { display: inline-flex; align-items: center; gap: 8px; line-height: var(--label-line); }
.db-terms-key i { flex: none; width: 12px; height: 12px; border-radius: 2px; }
.db-terms-key i.done { background: var(--ink-3); }
.db-terms-key i.cur { background: repeating-linear-gradient(135deg, var(--ink-3) 0 2.2px, transparent 2.2px 4px); box-shadow: inset 0 0 0 1px var(--ink-3); }
.db-terms-key i.todo { background: color-mix(in oklab, var(--ink-3) 24%, var(--surface)); }
.db-terms-key i.fail { box-shadow: inset 0 0 0 2px var(--bad); }
.db-terms-key i.outside { box-shadow: inset 0 0 0 1px var(--ink-3); }
@media (max-width: 760px) {
  .db-terms { scroll-snap-type: x mandatory; }
  .db-term { scroll-snap-align: start; }
}
@media print {
  .db-terms-wrap { display: flex; flex-direction: column-reverse; gap: 8px; }
  .db-terms { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
  .db-term { break-inside: avoid; }
  .lb { white-space: normal; }
}
</style>
