<script lang="ts">
import type { GroupId } from '../groups.js';
import type { IconName } from '../shell/icons.js';

export interface FilterGroup {
  id: string;
  name: string;
  colour: GroupId;
  earned?: number | null | undefined;
  needed?: number | null | undefined;
  sharedWith?: string | null | undefined;
}
export interface FilterExtra {
  id: string;
  name: string;
  icon: IconName;
  count: string;
}
</script>

<script setup lang="ts">
import { computed } from 'vue';
import { groupClass } from '../groups.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import GroupGlyph from './GroupGlyph.vue';
import { COMPONENT_MESSAGES } from './messages.js';
import SelectMenu from './SelectMenu.vue';

defineOptions({ inheritAttrs: false });

const LIST_WIDTH_PX = 560;
const ALL = '';

const props = defineProps<{
  modelValue: string | null;
  groups: readonly FilterGroup[];
  label: string;
  total?: { earned: number; needed: number } | null | undefined;
  extras?: readonly FilterExtra[] | undefined;
  narrow?: boolean | undefined;
}>();
const emit = defineEmits<{ 'update:modelValue': [id: string | null] }>();
const m = useMessages(COMPONENT_MESSAGES);

interface Entry {
  value: string;
  label: string;
  colour: GroupId | null;
  icon: IconName;
  earned: number | null;
  needed: number | null;
  sharedWith: string | null;
  count: string | null;
  first: boolean;
}
const plain = { colour: null, earned: null, needed: null, sharedWith: null, count: null, first: false };

const entries = computed<Entry[]>(() => [
  { ...plain, value: ALL, label: m.value.allGroups, icon: 'columns', earned: props.total?.earned ?? null, needed: props.total?.needed ?? null },
  ...props.groups.map((group) => ({ ...plain, value: group.id, label: group.name, colour: group.colour, icon: 'columns' as const, earned: group.earned ?? null, needed: group.needed ?? null, sharedWith: group.sharedWith ?? null })),
  ...(props.extras ?? []).map((extra, i) => ({ ...plain, value: extra.id, label: extra.name, icon: extra.icon, count: extra.count, first: i === 0 })),
]);
const share = ({ earned, needed }: Entry): number => (earned === null || !needed ? 0 : Math.min(100, (earned / needed) * 100));
const showsProgress = computed(() => entries.value.some((entry) => entry.earned !== null));
</script>

<template>
  <SelectMenu
    :model-value="modelValue ?? ALL"
    :options="entries"
    :list-width-px="narrow ? undefined : LIST_WIDTH_PX"
    :aria-label="label"
    v-bind="$attrs"
    :class="['group-filter', { narrow, chosen: modelValue !== null, plain: !showsProgress }]"
    @update:model-value="emit('update:modelValue', $event === ALL ? null : $event)"
  >
    <template #value="{ option }">
      <template v-if="option">
        <GroupGlyph v-if="option.colour" :group="option.colour" size="sm" /><span v-else class="glyph sm neutral" aria-hidden="true"><Icon :name="option.icon" /></span>
        <span class="filter-who">
          <span class="filter-name">{{ option.label }}</span>
          <span v-if="option.earned !== null" class="filter-amount"><b>{{ option.earned }}</b><template v-if="option.needed !== null"> / {{ option.needed }}</template> {{ m.creditUnit(option.needed ?? option.earned) }}</span>
          <span v-else-if="option.count" class="filter-amount">{{ option.count }}</span>
        </span>
      </template>
    </template>
    <template #option="{ option }">
      <span :class="['filter-row', { first: option.first }]">
        <GroupGlyph v-if="option.colour" :group="option.colour" size="sm" /><span v-else class="glyph sm neutral" aria-hidden="true"><Icon :name="option.icon" /></span>
        <span class="filter-label">{{ option.label }}</span>
        <span v-if="option.sharedWith" class="filter-shared">{{ option.sharedWith }}</span>
        <span v-else-if="option.earned !== null && option.needed !== null" :class="['meter', option.colour && groupClass(option.colour)]" aria-hidden="true"><i :style="{ width: `${share(option)}%` }"></i></span>
        <span v-if="option.earned !== null" class="filter-amount"><b>{{ option.earned }}</b><template v-if="option.needed !== null"> / {{ option.needed }}</template> {{ m.creditUnit(option.needed ?? option.earned) }}</span>
        <span v-else-if="option.count" class="filter-amount">{{ option.count }}</span>
      </span>
    </template>
  </SelectMenu>
</template>

<style scoped>
.group-filter { max-width: 420px; }
.group-filter.narrow { max-width: none; }
.group-filter :deep(.ui-select-trigger) { height: var(--control); padding-block: 0; padding-left: 7px; font-size: var(--fs-md); font-weight: 600; }
.group-filter.chosen :deep(.ui-select-trigger) { border-color: var(--info); box-shadow: 0 0 0 1px var(--info); }
.glyph.neutral { background: var(--surface-3); color: var(--ink-2); box-shadow: none; }
.filter-who { flex: 1; min-width: 0; display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.filter-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.filter-amount { font-size: var(--fs-sm); font-weight: 500; color: var(--ink-2); text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.filter-amount b { font-weight: 600; color: var(--ink); }
.group-filter :deep(.ui-select-list) { max-width: min(560px, calc(100vw - 16px)); max-height: min(480px, 70dvh, var(--room, 100dvh)); }
.group-filter:not(.narrow) :deep(.ui-select-list) { width: 560px; }
.group-filter.narrow :deep(.ui-select-list) { width: 0; }
.group-filter.plain:not(.narrow) :deep(.ui-select-list) { width: 420px; }
.group-filter :deep(.ui-select-list li) { position: relative; min-height: 40px; padding: 6px 34px 6px 6px; }
.group-filter :deep(.ui-select-list li > .icon) { position: absolute; right: 10px; }
.group-filter :deep(.ui-select-list li[aria-selected='true']) { background: var(--hi); color: var(--ink); }
.filter-row { flex: 1; min-width: 0; display: grid; grid-template-columns: 26px minmax(0, 1fr) 112px 92px; align-items: center; gap: 4px 12px; }
.filter-row > .glyph { grid-column: 1; justify-self: center; }
.filter-label { grid-column: 2; line-height: 1.35; color: var(--ink); }
.filter-row > :is(.meter, .filter-shared) { grid-column: 3; }
.filter-row > .meter > i { background: var(--c, var(--ink)); }
.filter-shared { font-size: var(--fs-xs); font-weight: 500; color: var(--ink-2); }
.filter-row > .filter-amount { grid-column: 4; }
.plain .filter-row { grid-template-columns: 26px minmax(0, 1fr) auto; }
.plain .filter-row > .filter-amount { grid-column: 3; }
.filter-row.first::before { content: ''; position: absolute; inset: -1px 0 auto; border-top: 1px solid var(--line); }

.narrow:not(.plain) :deep(.ui-select-trigger) { height: 60px; }
.narrow .filter-who { display: grid; gap: 0; line-height: 1.35; }
.narrow .filter-who .filter-amount { text-align: left; }
.narrow .filter-name { font-size: var(--fs-sm); white-space: normal; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; }
.narrow:not(.plain) .filter-row { grid-template-columns: 26px minmax(0, 1fr) auto; }
.narrow:not(.plain) .filter-row > .filter-amount { grid-column: 3; grid-row: 1; }
.narrow .filter-row > :is(.meter, .filter-shared) { grid-column: 2 / 4; grid-row: 2; }
.narrow .filter-row > .meter { height: 6px; }
</style>
