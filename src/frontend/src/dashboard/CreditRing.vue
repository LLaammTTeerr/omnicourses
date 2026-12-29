<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId } from 'vue';
import CountUp from '../components/CountUp.vue';
import { localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import { useCountUp } from '../motion.js';
import { colourClass, DONUT, segments, type Row, type RowState, type SegmentKind } from './dashboard.js';
import GroupTip from './GroupTip.vue';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ rows: readonly RowState[]; passed: number; total: number | null; remaining: number | null; focus?: string | null }>();
const emit = defineEmits<{ focus: [key: string | null]; open: [row: Row] }>();

const ARC_CLASS: Record<SegmentKind, string> = { d: 'solid', c: 'cur', left: 'air' };
const CENTRE = DONUT.size / 2;
const LEAVE_MS = 90;
const STRIPE = { pitch: 8, width: 4 } as const;

const id = useId();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);
const sweep = useCountUp(1);

const arcs = computed(() => segments(props.rows, props.total));
const still = computed(() => arcs.value.filter((arc) => arc.kind === 'left'));
const swept = computed(() => arcs.value.filter((arc) => arc.kind !== 'left'));
const colours = computed(() => [...new Set(props.rows.map(({ row }) => row.colour))]);
const fillOf = (kind: SegmentKind, row: Row) => (kind === 'c' ? { fill: `url(#${id}-${row.colour})` } : undefined);
const nameOf = (row: Row): string => (row.kind === 'together' ? m.value.together : localGroupName(row, locale.lang));
const spoken = computed(() => {
  const parts = props.rows.filter(({ row }) => row.kind === 'group').map(({ row, d }) => m.value.donutPart(nameOf(row), d, row.required));
  return m.value.donutLabel(props.passed, props.total, parts.join(', '));
});

const under = ref<string | null>(null);
const tipRow = computed(() => props.rows.find(({ row }) => row.key === under.value) ?? null);
const pointer = ref({ x: 0, y: 0 });
let leaving: ReturnType<typeof setTimeout> | undefined;

function light(key: string | null): void {
  if (under.value === key) return;
  under.value = key;
  emit('focus', key);
}

function leave(): void {
  clearTimeout(leaving);
  leaving = setTimeout(() => light(null), LEAVE_MS);
}

function move({ target, clientX, clientY }: PointerEvent): void {
  const arc = (target as Element).closest<SVGGElement>('.arc');
  if (!arc) {
    if (under.value) leave();
    return;
  }
  clearTimeout(leaving);
  light(arc.dataset.g ?? null);
  pointer.value = { x: clientX, y: clientY };
}

onBeforeUnmount(() => clearTimeout(leaving));
</script>

<template>
  <div :class="['db-donut', { focus: focus }]" data-test="donut" @pointermove="move" @pointerleave="leave">
    <svg :viewBox="`0 0 ${DONUT.size} ${DONUT.size}`" role="img" :aria-label="spoken">
      <defs>
        <pattern v-for="colour in colours" :id="`${id}-${colour}`" :key="colour" :class="colourClass(colour)" :width="STRIPE.pitch" :height="STRIPE.pitch" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect class="stripe" :width="STRIPE.width" :height="STRIPE.pitch" />
        </pattern>
      </defs>
      <mask :id="`${id}-sweep`"><circle class="sweep" :cx="CENTRE" :cy="CENTRE" :r="DONUT.sweepRadius" pathLength="1" :stroke-dashoffset="1 - sweep" :transform="`rotate(-90 ${CENTRE} ${CENTRE})`" /></mask>
      <g v-for="(layer, n) in [still, swept]" :key="n" :mask="n ? `url(#${id}-sweep)` : undefined">
        <template v-for="(arc, i) in layer" :key="i">
          <g v-if="arc.state" :class="['arc', colourClass(arc.state.row.colour), { on: focus === arc.state.row.key }]" :data-g="arc.state.row.key">
            <path :class="ARC_CLASS[arc.kind]" :d="arc.path" :style="fillOf(arc.kind, arc.state.row)" />
            <path class="hit" :d="arc.hit" aria-hidden="true" @click="emit('open', arc.state.row)" />
          </g>
          <path v-else class="rest" :d="arc.path" />
        </template>
      </g>
    </svg>
    <div class="db-center">
      <b data-test="credits-toward-total"><CountUp :value="passed" /></b>
      <span>{{ m.ofCredits(total) }}</span>
      <span v-if="remaining !== null" class="left" data-test="credits-remaining">{{ m.creditsLeft(remaining) }}</span>
    </div>
    <GroupTip v-if="tipRow" :state="tipRow" :x="pointer.x" :y="pointer.y" />
  </div>
</template>

<style scoped>
.g-none { --c: var(--ink-3); }
.db-donut { position: relative; width: 204px; aspect-ratio: 1; }
svg { display: block; width: 100%; height: 100%; overflow: visible; }
.sweep { fill: none; stroke: #fff; stroke-width: 60; stroke-dasharray: 1; }
.arc { transition: opacity var(--dur-small) var(--ease-out); }
.solid { fill: var(--c); }
.stripe { fill: var(--c); }
.cur { stroke: var(--c); stroke-width: 1; }
.air { fill: color-mix(in oklab, var(--c) 16%, var(--surface-3)); }
.rest { fill: var(--surface-3); }
.hit { fill: transparent; cursor: pointer; }
.focus .arc:not(.on) { opacity: 0.25; }
.db-center { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; pointer-events: none; }
.db-center b { font: 700 var(--fs-caption)/1 var(--display); letter-spacing: -0.03em; color: color-mix(in oklab, var(--info) 78%, var(--ink)); font-variant-numeric: proportional-nums; }
.db-center > span { margin-top: 4px; font-size: var(--fs-sm); color: var(--ink-3); }
</style>
