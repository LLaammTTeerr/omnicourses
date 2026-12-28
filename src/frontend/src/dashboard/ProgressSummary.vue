<script lang="ts">
import type { GpaPoint } from './GpaLine.vue';

export interface GpaFigure {
  value: number | null;
  change: { points: number; since: string } | null;
  line: readonly GpaPoint[];
}
export interface TermFigure {
  label: string;
  value: string;
  unit?: string;
  note?: string | null;
  hint?: string;
  test: string;
}
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { formatAverage } from '../audit/present.js';
import CountUp from '../components/CountUp.vue';
import { useLocale, useMessages } from '../locale.js';
import CreditRing from './CreditRing.vue';
import { SPARK_MIN_TERMS, type Row, type RowState } from './dashboard.js';
import FigureTile from './FigureTile.vue';
import GpaLine from './GpaLine.vue';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{
  rows: readonly RowState[];
  passed: number;
  total: number | null;
  remaining: number | null;
  gpa: GpaFigure;
  term: TermFigure;
  selected?: number | null;
  focus?: string | null;
  once?: string | undefined;
}>();
const emit = defineEmits<{ focus: [key: string | null]; open: [row: Row]; pick: [index: number] }>();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);

const average = (value: number): string => formatAverage(value, locale.lang);
const signed = (points: number): string => (points < 0 ? '−' : '+') + average(Math.abs(points));
const hasLine = computed(() => props.gpa.line.length >= SPARK_MIN_TERMS);
const tone = computed(() => {
  const points = props.gpa.change?.points ?? 0;
  return points === 0 ? undefined : points > 0 ? 'ok' : 'bad';
});
</script>

<template>
  <section class="card db-top" :aria-label="m.progress">
    <CreditRing :rows="rows" :passed="passed" :total="total" :remaining="remaining" :focus="focus ?? null" :once="once" @focus="emit('focus', $event)" @open="emit('open', $event)" />
    <div class="db-stats" data-test="stats">
      <FigureTile class="db-stat gpa" :label="m.cumulativeGpa">
        <span data-test="gpa-accumulated-average"><CountUp v-if="gpa.value !== null" :value="gpa.value" :format="average" :once="once && `${once}-gpa`" /><template v-else>–</template><small>/10</small></span>
        <template v-if="hasLine || gpa.change" #end>
          <span class="change"><span v-if="gpa.change" :class="['chip', tone]" :title="m.comparedWith(gpa.change.since)" data-test="gpa-change">{{ signed(gpa.change.points) }}</span></span>
          <GpaLine v-if="hasLine" :points="gpa.line" :selected="selected ?? null" @pick="emit('pick', $event)" />
        </template>
      </FigureTile>
      <FigureTile class="db-stat" :label="term.label" :title="term.hint" :data-test="term.test">
        {{ term.value }}<small v-if="term.unit">{{ term.unit }}</small>
        <template v-if="term.note" #end>{{ term.note }}</template>
      </FigureTile>
    </div>
  </section>
</template>

<style scoped>
.db-top { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 32px; align-items: center; }
.db-stats { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 12px; min-width: 0; }
.stat-value small { margin-left: 2px; font-size: var(--fs-md); font-weight: 500; letter-spacing: 0; color: var(--ink-3); }
.change { display: flex; justify-content: flex-end; min-width: 76px; }
@media (max-width: 1100px) { .db-stats { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 760px) {
  .db-top { grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 22px; }
  .db-stats { width: 100%; }
  .gpa :deep(.end) { flex-direction: column-reverse; align-items: flex-end; gap: 4px; min-height: 64px; }
  .change { min-height: 26px; }
}
</style>
