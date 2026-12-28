<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue';
import CountUp from '../components/CountUp.vue';
import { localGroupName } from '../curriculum/present.js';
import { useLocale, useMessages } from '../locale.js';
import { useCountUp } from '../motion.js';
import { colourClass, DONUT, segments, type Row, type RowState, type SegmentKind } from './dashboard.js';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ rows: readonly RowState[]; passed: number; total: number | null; remaining: number | null; focus?: string | null; once?: string | undefined }>();
const emit = defineEmits<{ focus: [key: string | null]; open: [row: Row] }>();

const ARC_CLASS: Record<SegmentKind, string> = { d: 'solid', c: 'cur', left: 'air' };
const CENTRE = DONUT.size / 2;
const LEAVE_MS = 90;
const TIP_OFFSET = 16;
const TIP_EDGE = 8;

const id = useId();
const locale = useLocale();
const m = useMessages(DASHBOARD_MESSAGES);
const sweep = useCountUp(1, { once: props.once && `${props.once}-ring` });

const arcs = computed(() => segments(props.rows, props.total));
const still = computed(() => arcs.value.filter((arc) => arc.kind === 'left'));
const swept = computed(() => arcs.value.filter((arc) => arc.kind !== 'left'));
const nameOf = (row: Row): string => (row.kind === 'together' ? m.value.together : localGroupName(row, locale.lang));
const spoken = computed(() => {
  const parts = props.rows.filter(({ row }) => row.kind === 'group').map(({ row, d }) => m.value.donutPart(nameOf(row), d, row.required));
  return m.value.donutLabel(props.passed, props.total, parts.join(', '));
});

const under = ref<string | null>(null);
const tipRow = computed(() => props.rows.find(({ row }) => row.key === under.value) ?? null);
const tip = ref<HTMLElement | null>(null);
const place = ref({ x: 0, y: 0 });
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

async function move({ target, clientX, clientY }: PointerEvent): Promise<void> {
  const arc = (target as Element).closest<SVGGElement>('.arc');
  if (!arc) {
    if (under.value) leave();
    return;
  }
  clearTimeout(leaving);
  light(arc.dataset.g ?? null);
  await nextTick();
  const { offsetWidth: width, offsetHeight: height } = tip.value ?? { offsetWidth: 0, offsetHeight: 0 };
  place.value = {
    x: clientX + TIP_OFFSET + width > innerWidth - TIP_EDGE ? clientX - width - TIP_OFFSET : clientX + TIP_OFFSET,
    y: clientY + TIP_OFFSET + height > innerHeight - TIP_EDGE ? clientY - height - TIP_OFFSET : clientY + TIP_OFFSET,
  };
}

onBeforeUnmount(() => clearTimeout(leaving));
</script>

<template>
  <div :class="['db-donut', { focus: focus }]" data-test="donut" @pointermove="move" @pointerleave="leave">
    <svg :viewBox="`0 0 ${DONUT.size} ${DONUT.size}`" role="img" :aria-label="spoken">
      <mask :id="`${id}-sweep`"><circle class="sweep" :cx="CENTRE" :cy="CENTRE" :r="DONUT.sweepRadius" pathLength="1" :stroke-dashoffset="1 - sweep" :transform="`rotate(-90 ${CENTRE} ${CENTRE})`" /></mask>
      <g v-for="(layer, n) in [still, swept]" :key="n" :mask="n ? `url(#${id}-sweep)` : undefined">
        <template v-for="(arc, i) in layer" :key="i">
          <g v-if="arc.state" :class="['arc', colourClass(arc.state.row.colour), { on: focus === arc.state.row.key }]" :data-g="arc.state.row.key">
            <path :class="ARC_CLASS[arc.kind]" :d="arc.path" />
            <path class="hit" :d="arc.hit" aria-hidden="true" @click="emit('open', arc.state.row)" />
          </g>
          <path v-else class="rest" :d="arc.path" />
        </template>
      </g>
    </svg>
    <div class="db-center">
      <b data-test="credits-toward-total"><CountUp :value="passed" :once="once && `${once}-credits`" /></b>
      <span>{{ m.ofCredits(total) }}</span>
      <span v-if="remaining !== null" class="left" data-test="credits-remaining">{{ m.creditsLeft(remaining) }}</span>
    </div>
    <Teleport to="body">
      <div v-if="tipRow" ref="tip" class="db-tip show" role="tooltip" :style="{ transform: `translate(${place.x}px,${place.y}px)` }">
        <div :class="colourClass(tipRow.row.colour)">
          <b><i></i>{{ nameOf(tipRow.row) }}</b>
          <p><span>{{ m.passed }}</span><span>{{ m.cr(tipRow.d) }}</span></p>
          <p v-if="tipRow.c"><span>{{ m.inProgress }}</span><span>{{ m.cr(tipRow.c) }}</span></p>
          <p v-if="tipRow.row.required !== null"><span>{{ m.left }}</span><span>{{ tipRow.left === null ? '—' : m.cr(tipRow.left) }}</span></p>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.g-none { --c: var(--ink-3); }
.db-donut { position: relative; width: 184px; aspect-ratio: 1; }
svg { display: block; width: 100%; height: 100%; overflow: visible; }
.sweep { fill: none; stroke: #fff; stroke-width: 60; stroke-dasharray: 1; }
.arc { transition: opacity var(--dur-small) var(--ease-out); }
.solid { fill: var(--c); }
.cur { fill: var(--edge-strong); }
.air { fill: color-mix(in oklab, var(--c) 16%, var(--surface-3)); }
.rest { fill: var(--surface-3); }
.hit { fill: transparent; cursor: pointer; }
.focus .arc:not(.on) { opacity: 0.35; }
.db-center { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; pointer-events: none; }
.db-center b { font: 700 var(--fs-hero)/1 var(--display); letter-spacing: -0.035em; font-variant-numeric: proportional-nums; }
.db-center > span { margin-top: 4px; font-size: var(--fs-sm); color: var(--ink-3); }
.db-tip { position: fixed; left: 0; top: 0; z-index: 80; pointer-events: none; min-width: 190px; padding: 12px; border-radius: var(--r-sm); background: var(--ink); color: var(--on-ink); font-size: var(--fs-sm); box-shadow: var(--shadow-lg); }
.db-tip b { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.db-tip i { width: 10px; height: 10px; border-radius: 2px; background: var(--c); }
.db-tip p { display: flex; justify-content: space-between; gap: 16px; }
.db-tip p span:last-child { font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
