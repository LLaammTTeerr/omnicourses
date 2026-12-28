<script setup lang="ts">
import { computed } from 'vue';
import { groupClass, groupShort, type GroupId } from '../groups.js';
import { useLocale, useMessages } from '../locale.js';
import { COMPONENT_MESSAGES } from './messages.js';

const props = withDefaults(
  defineProps<{
    code: string;
    name?: string | undefined;
    credits?: number | null;
    group?: GroupId | null;
    as?: 'button' | 'div' | 'a';
    density?: 'regular' | 'compact';
    vacant?: boolean;
    wholeName?: boolean;
  }>(),
  { name: '', credits: null, group: null, as: 'div', density: 'regular' },
);
defineSlots<{ default?(): unknown; status?(): unknown; trailing?(): unknown }>();
const locale = useLocale();
const m = useMessages(COMPONENT_MESSAGES);
const badgeClass = computed(() => (props.group && !props.vacant ? ['c', groupClass(props.group)] : []));
</script>

<template>
  <component :is="as" :type="as === 'button' ? 'button' : undefined" class="course-tile" :class="[density, { pressable: as !== 'div', vacant, 'whole-name': wholeName }]">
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
  transition: transform var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.course-tile.compact { gap: 4px; padding: 8px 12px; }
.course-tile.vacant { border-style: dashed; border-color: var(--edge-strong); background: var(--surface-2); box-shadow: none; }
.pressable { cursor: pointer; }
.pressable:active { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.course-tile[aria-pressed='true'] { border-color: var(--acc); box-shadow: 0 0 0 1px var(--acc); }
.course-tile:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; border-radius: var(--r-sm); }
.course-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }
.course-code { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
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
@media (forced-colors: active) {
  .course-tile[aria-pressed='true'] { outline: 3px double Highlight; outline-offset: -5px; }
}
</style>
