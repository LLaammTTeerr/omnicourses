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
    <div class="field">
      <span class="label">{{ text.program }}</span>
      <SelectMenu :model-value="program.id" :aria-label="text.program" :options="programs.map((item) => ({ value: item.id, label: `${item.code} · ${item.nameVi}` }))" data-test="admin-program" @update:model-value="emit('pick-program', $event)" />
    </div>
    <div v-if="program.curricula.length" class="field">
      <span class="label">{{ text.cohort }}</span>
      <SelectMenu :model-value="cohort?.id" :aria-label="text.cohort" :options="program.curricula.map((item) => ({ value: item.id, label: text.cohortOption(item.cohortYear) }))" data-test="admin-cohort" @update:model-value="emit('pick-cohort', $event)" />
    </div>
    <div v-if="curriculum" class="grow small" data-test="curriculum-summary">
      <b>{{ (locale.lang === 'en' && curriculum.nameEn) || curriculum.nameVi }} · {{ curriculum.code }}</b><br />{{ text.thisCohortOnly }}
    </div>
    <div class="banner-acts">
      <button id="program-edit" class="btn sm" type="button" :disabled="busy" :aria-label="m.programs.editProgramLabel(program.code)" data-test="program-edit" @click="emit('edit-program', $event)">
        <Icon name="edit" size="sm" />{{ m.programs.editProgram }}
      </button>
      <button v-if="cohort" id="cohort-edit" class="btn sm" type="button" :disabled="busy" :aria-label="m.programs.editCohortLabel(cohort.cohortYear)" data-test="cohort-edit" @click="emit('edit-cohort', $event)">
        <Icon name="edit" size="sm" />{{ m.programs.editCohort }}
      </button>
      <button id="cohort-add" class="btn sm" type="button" :disabled="busy" data-test="cohort-add" @click="emit('add-cohort', $event)"><Icon name="plus" size="sm" />{{ m.programs.addCohort }}</button>
    </div>
  </div>
</template>

<style scoped>
.admin-banner { display: flex; align-items: center; gap: 14px; padding: 14px 18px; background: color-mix(in oklab, var(--hi) 55%, var(--surface)); border-radius: 16px; border: 1px solid var(--edge); flex-wrap: wrap; }
.admin-banner .field { min-width: 180px; }
.admin-banner .grow { flex: 1; min-width: 200px; }
.admin-banner .banner-acts { display: flex; flex-wrap: wrap; gap: 6px; }
@media screen { :root[data-theme='dark'] .admin-banner { border-color: color-mix(in oklab, var(--info) 30%, var(--edge)); } }
</style>
