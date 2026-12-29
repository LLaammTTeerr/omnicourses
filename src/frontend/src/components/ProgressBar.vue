<script setup lang="ts">
import { computed } from 'vue';
import { groupClass, type GroupId } from '../groups.js';
import { useMessages } from '../locale.js';
import { COMPONENT_MESSAGES } from './messages.js';

export type BarTone = GroupId | 'neutral' | 'ok' | 'info' | 'warn' | 'bad' | 'planned';
export interface BarSegment {
  key: string;
  value: number;
  tone: BarTone;
  text?: string;
}

const STATUS_TONES: readonly BarTone[] = ['neutral', 'ok', 'info', 'warn', 'bad', 'planned'];

const props = withDefaults(
  defineProps<{
    label: string;
    max: number;
    value?: number | undefined;
    segments?: readonly BarSegment[] | undefined;
    tone?: BarTone;
    target?: number | undefined;
    targetLabel?: string | undefined;
    valueText?: string | undefined;
    amount?: 'beside' | 'none';
    size?: 'regular' | 'large';
  }>(),
  { tone: 'neutral', amount: 'beside', size: 'regular' },
);
const emit = defineEmits<{ part: [key: string | null] }>();
const m = useMessages(COMPONENT_MESSAGES);

const parts = computed<readonly BarSegment[]>(() => (props.segments ?? [{ key: 'value', value: props.value ?? 0, tone: props.tone }]).filter((part) => part.value > 0));
const sum = computed(() => parts.value.reduce((total, part) => total + part.value, 0));
const reached = computed(() => props.value ?? sum.value);
const scale = computed(() => Math.max(props.max, sum.value));
const percentOf = (amount: number, whole: number) => (whole > 0 ? Math.min(100, Math.max(0, (amount / whole) * 100)) : 0);
const targetText = computed(() => (props.target === undefined ? undefined : (props.targetLabel ?? m.value.target(props.target))));
const spoken = computed(() => [props.valueText ?? m.value.amount(reached.value, props.max), targetText.value].filter(Boolean).join(', '));
const partText = (part: BarSegment) => part.text ?? `${props.label} · ${m.value.amount(part.value, props.max)}`;
const summary = computed(() => (props.size === 'large' && parts.value.length ? parts.value.map(partText).join('\n') : undefined));
const toneClass = (tone: BarTone) => (STATUS_TONES.includes(tone) ? `tone-${tone}` : groupClass(tone as GroupId));
const leadTone = computed(() => {
  const tones = new Set(parts.value.filter((part) => part.tone !== 'planned').map((part) => part.tone));
  return tones.size === 1 ? [...tones][0] : undefined;
});
const partClass = (part: BarSegment) => (part.tone === 'planned' && leadTone.value ? ['tone-planned', 'led', toneClass(leadTone.value)] : toneClass(part.tone));
</script>

<template>
  <div class="progress" :class="size">
    <div
      class="progress-rail"
      role="progressbar"
      :tabindex="summary === undefined ? undefined : 0"
      :title="summary"
      :aria-label="label"
      aria-valuemin="0"
      :aria-valuemax="max"
      :aria-valuenow="Math.min(Math.max(reached, 0), max)"
      :aria-valuetext="spoken"
    >
      <div class="progress-track">
        <div class="progress-fill">
          <span v-for="part in parts" :key="part.key" class="progress-part" :class="partClass(part)" :title="partText(part)" :style="{ width: `${percentOf(part.value, scale)}%` }" @pointerenter="emit('part', part.key)" @pointerleave="emit('part', null)"></span>
        </div>
      </div>
      <span v-if="target !== undefined" class="progress-target" :style="{ left: `${percentOf(target, scale)}%` }" :title="targetText"></span>
    </div>
    <span v-if="amount === 'beside'" class="progress-amount" aria-hidden="true"><b>{{ reached }}</b> / {{ max }}</span>
  </div>
</template>

<style scoped>
.progress { display: flex; align-items: center; gap: 12px; min-width: 0; --bar-height: 8px; }
.progress.large { --bar-height: var(--bar-large); }
.progress-rail { position: relative; flex: 1; min-width: 0; }
.progress-track { height: var(--bar-height); overflow: hidden; border-radius: var(--r-pill); background: var(--surface-3); }
.progress-fill { display: flex; height: 100%; transform-origin: left; transition: transform var(--dur-fill) var(--ease-fill) calc(var(--delay-fill) + min(var(--stagger-index, 0), 8) * var(--stagger-step)); }
@starting-style {
  .progress-fill { transform: scaleX(0); }
}
.progress-part { flex: none; height: 100%; background: var(--c, var(--ink)); transition: opacity var(--dur-small) var(--ease-out); }
.progress-track:has(.progress-part:hover) .progress-part:not(:hover) { opacity: 0.35; }
.progress-part + .progress-part { box-shadow: inset 2px 0 0 var(--surface); }
.tone-neutral { --c: var(--ink); }
.tone-ok { --c: var(--ok); }
.tone-info { --c: var(--acc); }
.tone-warn { --c: var(--warn); }
.tone-bad { --c: var(--bad); }
.tone-planned:not(.led) { --c: var(--row-colour, var(--ink-3)); }
.tone-planned { background: repeating-linear-gradient(135deg, var(--c) 0 4px, transparent 4px 8px); }
.progress-part.tone-planned { box-shadow: inset 0 0 0 1px var(--c); }
.progress-target {
  position: absolute; top: -4px; bottom: -4px; width: 2px; margin-left: -1px; border-radius: var(--r-pill);
  background: var(--ink); box-shadow: 0 0 0 2px var(--surface);
}
.progress-amount { flex: none; font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.progress-amount b { font-weight: 600; color: var(--ink); }
.large .progress-amount { font-size: var(--fs-md); }
@media (forced-colors: active) {
  .progress-track { border: 1px solid CanvasText; }
  .progress-part { forced-color-adjust: none; background: Highlight; box-shadow: none; border-inline-end: 2px solid Canvas; }
  .progress-target { background: CanvasText; }
}
</style>
