<script setup lang="ts">
import { computed } from 'vue';
import SelectMenu from '../components/SelectMenu.vue';
import { useMessages } from '../locale.js';
import type { AdminCurriculum, AdminProgram } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';

withDefaults(defineProps<{ programs: AdminProgram[]; program: AdminProgram; cohort?: AdminCurriculum | null; withCohort?: boolean; disabled?: boolean; testPrefix?: string }>(), {
  cohort: null,
  testPrefix: 'admin',
});
const emit = defineEmits<{ 'pick-program': [programId: string]; 'pick-cohort': [curriculumId: string] }>();
defineSlots<{ 'program-acts'?(): unknown; 'cohort-acts'?(): unknown }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);
</script>

<template>
  <div class="scope-bar">
    <div class="field program">
      <span class="label">{{ text.program }}</span>
      <div class="picker">
        <SelectMenu
          :model-value="program.id"
          :aria-label="text.program"
          :disabled="disabled"
          :options="programs.map((item) => ({ value: item.id, label: `${item.code} · ${item.nameVi}`, short: item.code }))"
          :data-test="`${testPrefix}-program`"
          @update:model-value="emit('pick-program', $event)"
        />
        <slot name="program-acts" />
      </div>
    </div>
    <div v-if="withCohort" class="field cohort">
      <span v-if="program.curricula.length" class="label">{{ text.cohort }}</span>
      <div class="picker">
        <SelectMenu
          v-if="program.curricula.length"
          :model-value="cohort?.id"
          :aria-label="text.cohort"
          :disabled="disabled"
          :options="program.curricula.map((item) => ({ value: item.id, label: text.cohortOption(item.cohortYear) }))"
          :data-test="`${testPrefix}-cohort`"
          @update:model-value="emit('pick-cohort', $event)"
        />
        <slot name="cohort-acts" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.scope-bar { display: flex; align-items: end; gap: 12px 22px; flex-wrap: wrap; }
.program { flex: 0 1 460px; min-width: 0; }
.picker { display: flex; align-items: center; gap: 4px; min-width: 0; }
.picker > :deep(:first-child:not(button)) { flex: 1 1 140px; min-width: 0; }
.picker > :deep(.btn) { flex: none; }
@media (max-width: 620px) { .program { flex-basis: 100%; } }
</style>
