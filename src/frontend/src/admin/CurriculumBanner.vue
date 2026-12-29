<script setup lang="ts">
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { AdminCurriculum, AdminProgram } from './api.js';
import { ADMIN_MESSAGES } from './messages.js';
import ScopeBar from './ScopeBar.vue';

defineProps<{ programs: AdminProgram[]; program: AdminProgram; cohort: AdminCurriculum | null; busy: boolean }>();
const emit = defineEmits<{ 'pick-program': [programId: string]; 'pick-cohort': [curriculumId: string]; 'edit-program': [from: Event]; 'edit-cohort': [from: Event]; 'add-cohort': [from: Event] }>();
const m = useMessages(ADMIN_MESSAGES);
</script>

<template>
  <ScopeBar :programs="programs" :program="program" :cohort="cohort" with-cohort @pick-program="emit('pick-program', $event)" @pick-cohort="emit('pick-cohort', $event)">
    <template #program-acts>
      <button id="program-edit" class="btn ghost icon-only" type="button" v-busy="busy" :aria-label="m.programs.editProgramLabel(program.code)" :title="m.programs.editProgramLabel(program.code)" data-test="program-edit" @click="emit('edit-program', $event)"><Icon name="edit" size="sm" /></button>
    </template>
    <template #cohort-acts>
      <button v-if="cohort" id="cohort-edit" class="btn ghost icon-only" type="button" v-busy="busy" :aria-label="m.programs.editCohortLabel(cohort.cohortYear)" :title="m.programs.editCohortLabel(cohort.cohortYear)" data-test="cohort-edit" @click="emit('edit-cohort', $event)"><Icon name="edit" size="sm" /></button>
      <button id="cohort-add" class="btn action" type="button" v-busy="busy" data-test="cohort-add" @click="emit('add-cohort', $event)"><Icon name="plus" size="sm" />{{ m.programs.addCohort }}</button>
    </template>
  </ScopeBar>
</template>
