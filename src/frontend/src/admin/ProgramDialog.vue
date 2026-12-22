<script setup lang="ts">
import { computed } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import AdminTextField from './AdminTextField.vue';
import { programValues, useValuesOnOpen, type ProgramField, type ProgramValues, type SavedProgram } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

const props = defineProps<{ open: boolean; program: SavedProgram | null; busy: boolean; problem: ProblemView<ProgramField> | null }>();
const emit = defineEmits<{ close: []; save: [values: ProgramValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.programs);

const values = useValuesOnOpen(() => props.open, () => programValues(props.program));

const TEXT_FIELDS = ['nameVi', 'nameEn', 'faculty'] as const;
</script>

<template>
  <ModalDialog :open="open" labelledby="program-dialog-title" :busy="busy" data-test="program-dialog" @close="emit('close')">
    <h2 id="program-dialog-title">{{ program ? text.programEdit(program.code) : text.programNew }}</h2>
    <form class="admin-form" novalidate @submit.prevent="emit('save', { ...values })">
      <AdminTextField
        v-model="values.code"
        prefix="program"
        field="code"
        :label="text.fields.code"
        :hint="program ? text.codeFixed : text.codeHint"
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
        :hint="field === 'nameVi' ? undefined : text.blankHint"
        :problem="problem"
        autocomplete="off"
        :lang="field === 'nameEn' ? 'en' : undefined"
        :autofocus="program !== null && field === 'nameVi'"
        :data-test="`program-${field}`"
      />
      <p class="hint" data-test="program-not-here">{{ text.programNotHere }}</p>
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : m.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
