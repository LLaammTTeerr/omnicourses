<script setup lang="ts">
import { computed, useSlots } from 'vue';
import { groupClass, groupShort, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { isUnremarkable, lookOfState, shownState, type CourseState } from './course-state.js';
import { COMPONENT_MESSAGES } from './messages.js';

const props = withDefaults(
  defineProps<{
    code: string;
    name?: string | undefined;
    credits?: number | null;
    group?: GroupId | null;
    as?: 'button' | 'div' | 'a';
    density?: 'regular' | 'compact' | 'mini';
    state?: CourseState | null;
    context?: 'grid' | 'board' | 'tray';
    drag?: 'lifted' | 'source' | null;
    vacant?: boolean;
    wholeName?: boolean;
  }>(),
  { name: '', credits: null, group: null, as: 'div', density: 'regular', state: null, context: 'grid', drag: null },
);
defineSlots<{ default?(): unknown; status?(): unknown; trailing?(): unknown }>();
const locale = useLocale();
const m = useMessages(COMPONENT_MESSAGES);
const slots = useSlots();
const shown = computed(() => (props.state ? shownState(props.state, locale.lang) : null));
const stated = computed(() => shown.value !== null && props.density === 'regular');
const unsaid = computed(() => props.state !== null && isUnremarkable(props.state.kind));
const creditsText = computed(() => (props.state?.kind === 'creditsUnknown' || props.credits === null ? m.value.creditsUnknown : m.value.credits(props.credits)));
const look = computed(() => (props.state ? `is-${lookOfState(props.state.kind)}` : null));
const groupColour = computed(() => (props.group ? { '--c': `var(--${props.group})` } : undefined));
const badgeClass = computed(() => (props.group && !props.vacant ? ['c', groupClass(props.group)] : []));
</script>

<template>
  <component :is="as" v-if="shown && density === 'mini'" :type="as === 'button' ? 'button' : undefined" class="course-mini" :style="groupColour" :class="[look, `tone-${shown.tone}`, { pressable: as !== 'div' }]">
    <span class="code course-code" :class="badgeClass">{{ code }}</span>
    <span class="course-say"><Icon v-if="shown.icon" :name="state!.kind === 'retaken' ? 'refresh' : shown.icon" /><span :class="{ 'sr-only': shown.grade }">{{ shown.text }}</span><template v-if="shown.grade">{{ ' ' }}{{ shown.grade }}</template></span>
  </component>
  <component :is="as" v-else-if="shown && stated" :type="as === 'button' ? 'button' : undefined" class="course-tile stated" :style="groupColour" :class="[`in-${context}`, look, drag, { pressable: as !== 'div', vacant, unsaid, 'whole-name': wholeName }]">
    <span class="course-top">
      <span class="code course-code" :class="badgeClass">{{ code }}</span>
    <small v-if="group" class="forced-colours-label" aria-hidden="true">{{ groupShort(group, locale.lang) }}</small>
      <span class="course-credits">{{ creditsText }}</span>
    </span>
    <span class="course-name" :title="name">{{ name }}</span>
    <span class="course-line" :class="`tone-${shown.tone}`" :data-state="state!.kind">
      <span class="course-say"><Icon v-if="shown.icon" :name="shown.icon" /><span class="course-word">{{ shown.text }}<template v-if="shown.grade && slots.trailing">{{ ' ' }}{{ shown.grade }}</template></span></span>
      <b v-if="shown.grade && !slots.trailing" class="course-grade">{{ shown.grade }}</b>
      <span v-if="slots.trailing" class="course-controls"><slot name="trailing" /></span>
    </span>
    <slot />
  </component>
  <component :is="as" v-else :type="as === 'button' ? 'button' : undefined" class="course-tile" :class="[density, { pressable: as !== 'div', vacant, 'whole-name': wholeName }]">
    <span class="course-top">
      <span class="code course-code" :class="badgeClass">{{ code }}</span>
      <span v-if="credits !== null" class="course-credits">{{ m.credits(credits) }}</span>
    </span>
    <span v-if="name || (density === 'compact' && $slots.trailing)" class="course-main">
      <span class="course-name" :title="name">{{ name }}</span>
      <span v-if="density === 'compact' && $slots.trailing" class="course-trailing"><slot name="trailing" /></span>
    </span>
    <small v-if="group" class="forced-colours-label" aria-hidden="true">{{ groupShort(group, locale.lang) }}</small>
    <span v-if="$slots.status || (density === 'regular' && $slots.trailing)" class="course-foot">
      <span class="course-status"><slot name="status" /></span>
      <span v-if="density === 'regular' && $slots.trailing" class="course-trailing"><slot name="trailing" /></span>
    </span>
    <slot />
  </component>
</template>

<style scoped>
.course-tile {
  position: relative; display: flex; flex-direction: column; gap: 8px; width: 100%; min-width: 0; height: 100%; padding: 12px;
  background: var(--surface); color: var(--ink); border: 1px solid var(--edge); border-radius: var(--r-sm); box-shadow: var(--shadow-sm);
  text-align: left; text-decoration: none; font-size: var(--fs-md);
  transition: transform var(--dur-small) var(--ease-spring), border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.course-tile.compact { gap: 4px; padding: 8px 12px; }
.course-tile.vacant { border-style: dashed; border-color: var(--edge-strong); background: var(--surface-2); box-shadow: none; }
.pressable { cursor: pointer; }
.pressable:active { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.course-tile[aria-pressed='true'] { border-color: var(--acc); box-shadow: 0 0 0 1px var(--acc); }
.course-tile:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; border-radius: var(--r-sm); }
.course-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.course-code { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.course-code.c { display: inline; padding: 0; background: none; color: inherit; font-weight: 700; }
.course-code.c::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: var(--r-xs); background: var(--c); print-color-adjust: exact; }
.course-credits { flex: none; font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.course-main { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.course-name {
  min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden;
  font-weight: 600; line-height: 1.35; overflow-wrap: anywhere;
}
.whole-name .course-name { -webkit-line-clamp: none; line-clamp: none; }
.vacant .course-name { font-weight: 500; color: var(--ink-2); }
.course-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; min-height: var(--course-foot-height, 0); margin-top: auto; padding: var(--course-foot-room, 0); }
.course-status { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; min-width: 0; }
.course-trailing { flex: none; display: flex; align-items: center; gap: 4px; }
@media (hover: hover) {
  .pressable:hover { border-color: var(--edge-strong); box-shadow: var(--shadow); }
}
.course-tile.stated {
  --line-height: var(--tile-line); display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: 1.375rem minmax(2lh, 1fr) var(--line-height); gap: 8px; line-height: round(1.35em, 1px);
  padding: 12px 0 0; overflow: hidden;
  transition: transform var(--dur-small) var(--ease-spring), border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), opacity var(--dur-small) var(--ease-out);
}
.stated.in-tray { --line-height: 2.5rem; }
.stated.in-board { --line-height: var(--tile-line-board); }
.stated .course-top { padding: 0 12px; }
.stated .course-credits { font-size: var(--fs-xs); color: var(--ink-2); }
.stated .course-name { margin: 0 12px; line-height: inherit; text-wrap: pretty; }
.stated.vacant { border-color: var(--field-edge); }
.course-line {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 0 4px 0 12px;
  border-top: 1px solid var(--line); background: var(--surface-2); color: var(--ink-2);
}
.course-say { display: inline-flex; align-items: center; gap: 4px; min-width: 0; font-size: var(--fs-xs); font-weight: 600; line-height: var(--label-line); white-space: nowrap; }
.course-say .icon { width: 14px; height: 14px; }
.course-word { overflow: hidden; text-overflow: ellipsis; }
.course-grade { flex: none; padding-right: 8px; font-size: var(--fs-md); font-weight: 600; line-height: var(--label-line); color: var(--ink); }
.course-line.tone-ok { background: color-mix(in oklab, var(--ok) 10%, var(--surface)); }
.course-line.tone-info { background: color-mix(in oklab, var(--info) 11%, var(--surface)); }
.course-line.tone-warn { background: color-mix(in oklab, var(--warn) 14%, var(--surface)); }
.course-line.tone-bad { background: color-mix(in oklab, var(--bad) 11%, var(--surface)); }
.tone-ok .course-say { color: color-mix(in oklab, var(--ok) 75%, var(--ink)); }
.tone-info .course-say { color: color-mix(in oklab, var(--info) 78%, var(--ink)); }
.tone-warn .course-say { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.tone-bad .course-say { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.course-line.tone-failed { background: color-mix(in oklab, var(--bad) 60%, #000); border-color: transparent; color: #fff; }
.course-line.tone-failed .course-grade { color: #fff; }
.course-controls { flex: none; display: flex; align-items: center; gap: 4px; margin-left: auto; }
.course-controls :deep(.tile-control) {
  display: grid; place-items: center; width: var(--tile-control); height: var(--tile-control); padding: 0; border: 0; border-radius: var(--r-xs);
  background: var(--surface-3); color: var(--ink); cursor: pointer; transition: background-color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring);
}
.course-controls :deep(.tile-control:active:not(:disabled)) { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.course-controls :deep(.tile-control:disabled) { opacity: 0.4; cursor: not-allowed; }
.stated[aria-pressed='true'] { background: color-mix(in oklab, var(--info) 6%, var(--surface)); }
.unsaid .course-say, .unsaid .course-line:not(:has(.course-controls)) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.unsaid:not(:has(.course-controls)) .course-name { grid-row: 2 / -1; align-self: start; -webkit-line-clamp: 3; line-clamp: 3; }
.unsaid.whole-name .course-name { -webkit-line-clamp: none; line-clamp: none; }
.stated.lifted { transform: scale(1.03); border-color: var(--edge-strong); box-shadow: var(--shadow-lg); cursor: grabbing; }
.stated.source { opacity: 0.35; box-shadow: none; }

.course-mini {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; height: var(--control-row); padding: 0 8px 0 4px;
  border: 1px solid var(--edge); border-radius: var(--r-sm); background: var(--surface); color: var(--ink-2); text-decoration: none;
  transition: transform var(--dur-small) var(--ease-spring), border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out);
}
.course-mini .course-say { font-size: var(--fs-sm); }
.course-mini.tone-failed { background: color-mix(in oklab, var(--bad) 11%, var(--surface)); border-color: color-mix(in oklab, var(--bad) 40%, var(--edge)); }
.course-mini.tone-failed .course-say { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.is-done, .stated.is-done[aria-pressed='true'] { --tint: var(--c, var(--acc)); background: color-mix(in oklab, var(--tint) 13%, var(--surface)); border-color: transparent; box-shadow: none; print-color-adjust: exact; }
.is-done .course-say { color: color-mix(in oklab, var(--tint) 70%, var(--ink)); }
.stated.is-done .course-line { background: transparent; border-top-color: transparent; color: var(--ink); }
.stated.is-done .course-line:has(.course-grade) .course-word { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.stated.is-done .course-grade { font-size: var(--fs-body); font-weight: 700; }
.is-now { --stripe: var(--c, var(--info)); background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--stripe) 16%, var(--surface)) 0 6px, color-mix(in srgb, var(--stripe) 4%, var(--surface)) 6px 12px); print-color-adjust: exact; }
.is-now:not([aria-pressed='true'], .lifted) { border-color: transparent; box-shadow: none; }
.is-now :is(.course-credits, .course-say) { color: var(--ink); }
.stated.is-now .course-line { background: transparent; border-top-color: transparent; }
.is-quiet { background: var(--surface-2); }
.is-quiet:not([aria-pressed='true'], .lifted, .vacant) { border-color: transparent; box-shadow: none; }
.in-board.is-quiet { background: var(--surface); }
.in-board.is-quiet:not([aria-pressed='true'], .lifted, .vacant) { border-color: var(--line); }
.is-locked:not([aria-pressed='true']) { border-style: dashed; border-color: var(--edge-strong); box-shadow: none; }
.is-locked .course-name { color: var(--ink-2); font-weight: 500; }
.is-locked .course-code.c::before { opacity: 0.55; }
.is-locked { background: transparent; }
.stated.is-locked .course-line { background: transparent; border-top-color: transparent; }
.stated.is-quiet .course-line { background: transparent; border-top-color: transparent; }
.is-locked .course-say { color: var(--ink-2); }
.is-bad:not([aria-pressed='true']) { border-color: var(--bad); }

@media (hover: hover) {
  .stated:is(.pressable, .in-board, .in-tray):hover:not(.lifted, .source, [aria-pressed='true']) { box-shadow: var(--shadow-raised); }
  .course-mini.pressable:hover { box-shadow: var(--shadow-raised); }
  .course-mini.pressable:hover:not(.is-done, .is-now, .is-bad) { border-color: var(--edge-strong); }
  .course-controls :deep(.tile-control:hover:not(:disabled)) { background: var(--edge-strong); }
}
@media (hover: hover) and (pointer: fine) {
  .in-board .course-controls { opacity: 0; transition: opacity var(--dur-press) var(--ease-out); }
  .in-board:is(:hover, :focus-within, .lifted) .course-controls, :focus-visible > .in-board .course-controls { opacity: 1; }
}
@media (forced-colors: active) {
  .course-tile[aria-pressed='true'] { outline: 3px double Highlight; outline-offset: -5px; }
}
</style>
