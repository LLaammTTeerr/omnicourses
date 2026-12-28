<script setup lang="ts">
import { computed } from 'vue';
import SelectMenu from '../components/SelectMenu.vue';
import type { Curriculum } from '../curriculum/api.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { AdminCurriculum, AdminProgram } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';

defineProps<{ programs: AdminProgram[]; program: AdminProgram; cohort: AdminCurriculum | null; curriculum: Curriculum | null; busy: boolean }>();
const emit = defineEmits<{ 'pick-program': [programId: string]; 'pick-cohort': [curriculumId: string]; 'edit-program': [from: Event]; 'edit-cohort': [from: Event]; 'add-cohort': [from: Event] }>();
const locale = useLocale();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);
</script>

<template>
  <div class="admin-banner">
    <div class="field program">
      <span class="label">{{ text.program }}</span>
      <div class="picker">
        <SelectMenu :model-value="program.id" :aria-label="text.program" :options="programs.map((item) => ({ value: item.id, label: `${item.code} · ${item.nameVi}` }))" data-test="admin-program" @update:model-value="emit('pick-program', $event)" />
        <button id="program-edit" class="btn ghost icon-only" type="button" :disabled="busy" :aria-label="m.programs.editProgramLabel(program.code)" :title="m.programs.editProgramLabel(program.code)" data-test="program-edit" @click="emit('edit-program', $event)"><Icon name="edit" size="sm" /></button>
      </div>
    </div>
    <div class="field cohort">
      <span v-if="program.curricula.length" class="label">{{ text.cohort }}</span>
      <div class="picker">
        <SelectMenu v-if="program.curricula.length" :model-value="cohort?.id" :aria-label="text.cohort" :options="program.curricula.map((item) => ({ value: item.id, label: text.cohortOption(item.cohortYear) }))" data-test="admin-cohort" @update:model-value="emit('pick-cohort', $event)" />
        <button v-if="cohort" id="cohort-edit" class="btn ghost icon-only" type="button" :disabled="busy" :aria-label="m.programs.editCohortLabel(cohort.cohortYear)" :title="m.programs.editCohortLabel(cohort.cohortYear)" data-test="cohort-edit" @click="emit('edit-cohort', $event)"><Icon name="edit" size="sm" /></button>
        <button id="cohort-add" class="btn" type="button" :disabled="busy" data-test="cohort-add" @click="emit('add-cohort', $event)"><Icon name="plus" size="sm" />{{ m.programs.addCohort }}</button>
      </div>
    </div>
    <p v-if="curriculum" class="small t2 summary" data-test="curriculum-summary">{{ (locale.lang === 'en' && curriculum.nameEn) || curriculum.nameVi }} · {{ curriculum.code }}</p>
  </div>
</template>

<style scoped>
.admin-banner { display: flex; align-items: end; gap: 12px 22px; flex-wrap: wrap; }
.program { flex: 1 1 280px; max-width: 460px; min-width: 0; }
.picker { display: flex; align-items: center; gap: 4px; min-width: 0; }
.picker > :first-child:not(button) { flex: 1 1 140px; min-width: 0; }
.picker > .btn { flex: none; }
.summary { flex-basis: 100%; }
</style>
