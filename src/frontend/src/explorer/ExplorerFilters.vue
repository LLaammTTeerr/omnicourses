<script setup lang="ts">
import { computed, ref } from 'vue';
import GroupFilter, { type FilterGroup } from '../components/GroupFilter.vue';
import SelectMenu from '../components/SelectMenu.vue';
import { REQUIREMENT_GROUP_KINDS, type RequirementGroupKind } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { STATUS_FILTERS, type CourseFilters, type StatusFilter } from './filters.js';
import { EXPLORER_MESSAGES } from './messages.js';

const ANY = '';

const props = defineProps<{
  filters: CourseFilters;
  active: boolean;
  groups: readonly FilterGroup[];
  statusCounts: Record<StatusFilter, number> | null;
  count: number | null;
}>();
const emit = defineEmits<{ change: [patch: Partial<CourseFilters>]; clear: [] }>();
const m = useMessages(EXPLORER_MESSAGES);
const searchField = ref<HTMLInputElement | null>(null);
defineExpose({ focus: () => searchField.value?.focus() });

interface StatusOption {
  value: StatusFilter | typeof ANY;
  label: string;
  count: number | null;
  disabled: boolean;
}
const statusOptions = computed<StatusOption[]>(() => [
  { value: ANY, label: m.value.anyStatus, count: null, disabled: false },
  ...STATUS_FILTERS.map((status) => {
    const count = props.statusCounts?.[status] ?? 0;
    return { value: status, label: m.value.statusFilters[status], count, disabled: count === 0 };
  }),
]);
const kindOptions = computed<{ value: RequirementGroupKind | typeof ANY; label: string }[]>(() => [{ value: ANY, label: m.value.anyKind }, ...REQUIREMENT_GROUP_KINDS.map((kind) => ({ value: kind, label: m.value.kinds[kind] }))]);
</script>

<template>
  <div class="card ex-tools" role="search">
    <label class="search-field ex-search">
      <span class="sr-only">{{ m.search }}</span>
      <Icon name="search" size="sm" />
      <input ref="searchField" :value="filters.search" class="input" type="search" :placeholder="m.searchPlaceholder" @input="emit('change', { search: ($event.target as HTMLInputElement).value })" />
    </label>
    <SelectMenu
      :class="['ex-pick', { chosen: filters.status }]"
      :model-value="filters.status ?? ANY"
      :options="statusOptions"
      :aria-label="m.status"
      :disabled="statusCounts === null"
      data-test="status-filter"
      @update:model-value="emit('change', { status: $event || null })"
    >
      <template #option="{ option }">
        <span class="ex-option"><span>{{ option.label }}</span>{{ ' ' }}<span v-if="option.count !== null" class="ex-option-count">{{ option.count }}</span></span>
      </template>
    </SelectMenu>
    <SelectMenu
      :class="['ex-pick', 'ex-kind', { chosen: filters.kind }]"
      :model-value="filters.kind ?? ANY"
      :options="kindOptions"
      :aria-label="m.kind"
      data-test="kind-filter"
      @update:model-value="emit('change', { kind: $event || null })"
    />
    <div class="ex-narrowed">
      <GroupFilter class="ex-group-filter" :model-value="filters.group" :groups="groups" :label="m.filter" data-test="group-filter" @update:model-value="emit('change', { group: $event })" />
      <span class="ex-count" role="status" data-test="match-count">{{ count === null ? '' : m.courses(count) }}</span>
      <button class="btn ghost icon-only" type="button" :aria-label="m.clearFilters" :title="m.clearFilters" :disabled="!active" data-test="clear-all" @click="emit('clear')"><Icon name="x" size="sm" /></button>
    </div>
  </div>
</template>

<style scoped>
.ex-tools { display: flex; align-items: center; gap: 12px; padding: 12px; }
.ex-search { flex: 1 1 230px; }
.ex-pick { flex: 0 0 168px; }
.ex-kind { flex-basis: 140px; }
.ex-pick :deep(.ui-select-trigger) { font-size: var(--fs-md); font-weight: 600; }
.ex-pick.chosen :deep(.ui-select-trigger) { border-color: var(--info); box-shadow: 0 0 0 1px var(--info); }
.ex-option { flex: 1; display: flex; justify-content: space-between; gap: 22px; }
.ex-option-count { font-weight: 500; color: var(--ink-2); }
.ex-narrowed { flex: 1 1 340px; display: flex; align-items: center; gap: 8px; min-width: 0; }
.ex-group-filter { flex: 1; }
.ex-count { flex: none; min-width: 84px; font-size: var(--fs-sm); text-align: right; color: var(--ink-2); white-space: nowrap; }
@media (max-width: 960px) {
  .ex-tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .ex-search, .ex-narrowed { grid-column: 1 / -1; }
  .ex-group-filter { max-width: none; }
}
</style>
