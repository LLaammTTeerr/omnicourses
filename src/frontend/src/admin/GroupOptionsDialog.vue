<script setup lang="ts">
import { computed } from 'vue';
import type { RequirementGroup } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import AdminFormDialog from './AdminFormDialog.vue';
import FieldErrors from './FieldErrors.vue';
import { enteredOptions, optionsText, useValuesOnOpen, type OPTION_FIELDS } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';

const props = defineProps<{ open: boolean; group: RequirementGroup | null; busy: boolean; problem: ProblemView<(typeof OPTION_FIELDS)[number]> | null }>();
const emit = defineEmits<{ close: []; save: [options: string[][]]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const values = useValuesOnOpen(() => props.open, () => ({ options: optionsText(props.group?.options ?? []) }));
</script>

<template>
  <AdminFormDialog
    name="options"
    :open="open"
    :title="group ? text.optionsTitle(group.name) : ''"
    :lead="text.optionsLead"
    :busy="busy"
    :problem="problem"
    data-test="options-dialog"
    @close="emit('close')"
    @submit="emit('save', enteredOptions(values.options))"
    @reload="emit('reload')"
  >
    <div class="field">
      <label for="options-codes">{{ text.optionsField }}</label>
      <textarea
        id="options-codes"
        v-model="values.options"
        class="input mono"
        rows="4"
        spellcheck="false"
        placeholder="CS468&#10;CS469 + CS470"
        data-test="options-codes"
        :aria-invalid="problem?.fields.options ? 'true' : undefined"
        :aria-describedby="['options-hint', problem?.fields.options && 'options-error'].filter(Boolean).join(' ')"
      ></textarea>
      <p id="options-hint" class="hint">{{ text.optionsHint }}</p>
      <FieldErrors id="options-error" :problem="problem" field="options" />
    </div>
  </AdminFormDialog>
</template>
