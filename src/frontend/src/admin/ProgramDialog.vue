<script setup lang="ts">
import { computed } from 'vue';
import { useMessages } from '../locale.js';
import AdminFormDialog from './AdminFormDialog.vue';
import AdminTextField from './AdminTextField.vue';
import { programValues, useDirty, useValuesOnOpen, type ProgramField, type ProgramValues, type SavedProgram } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';

const props = defineProps<{ open: boolean; program: SavedProgram | null; busy: boolean; problem: ProblemView<ProgramField> | null }>();
const emit = defineEmits<{ close: []; save: [values: ProgramValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.programs);

const values = useValuesOnOpen(() => props.open, () => programValues(props.program));
const dirty = useDirty(() => props.open, values);

const TEXT_FIELDS = ['nameVi', 'nameEn', 'faculty'] as const;
</script>

<template>
  <AdminFormDialog
    name="program-dialog"
    :open="open"
    :title="program ? text.programEdit(program.code) : text.programNew"
    :save="program ? text.programSave : text.addProgram"
    :dirty="dirty"
    :busy="busy"
    :problem="problem"
    data-test="program-dialog"
    @close="emit('close')"
    @submit="emit('save', { ...values })"
    @reload="emit('reload')"
  >
    <AdminTextField
      v-model="values.code"
      prefix="program"
      field="code"
      :label="text.fields.code"
      :hint="program ? undefined : text.codeHint"
      :placeholder="program ? undefined : 'ZZ-PROG'"
      :problem="problem"
      class="mono"
      autocomplete="off"
      spellcheck="false"
      :readonly="program !== null"
      :autofocus="program === null"
      data-test="program-code"
    />
    <AdminTextField
      v-for="field in TEXT_FIELDS"
      :key="field"
      v-model="values[field]"
      prefix="program"
      :field="field"
      :label="text.fields[field]"
      :optional="field !== 'nameVi'"
      :problem="problem"
      autocomplete="off"
      :lang="field === 'nameEn' ? 'en' : undefined"
      :autofocus="program !== null && field === 'nameVi'"
      :data-test="`program-${field}`"
    />
    <p class="hint" data-test="program-not-here">{{ text.programNotHere }}</p>
  </AdminFormDialog>
</template>
