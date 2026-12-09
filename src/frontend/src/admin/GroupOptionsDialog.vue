<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import type { RequirementGroup } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import FieldErrors from './FieldErrors.vue';
import { enteredOptions, optionsText, type OPTION_FIELDS } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

const props = defineProps<{ open: boolean; group: RequirementGroup | null; busy: boolean; problem: ProblemView<(typeof OPTION_FIELDS)[number]> | null }>();
const emit = defineEmits<{ close: []; save: [options: string[][]]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const typed = ref('');
watch(
  () => props.open,
  (open) => {
    if (open) typed.value = optionsText(props.group?.options ?? []);
  },
  { immediate: true },
);
</script>

<template>
  <ModalDialog :open="open" labelledby="options-title" describedby="options-lead" :busy="busy" data-test="options-dialog" @close="emit('close')">
    <h2 id="options-title">{{ group ? text.optionsTitle(group.name) : '' }}</h2>
    <p id="options-lead" class="t2 small">{{ text.optionsLead }}</p>
    <form class="admin-form" novalidate @submit.prevent="emit('save', enteredOptions(typed))">
      <div class="field">
        <label for="options-codes">{{ text.optionsField }}</label>
        <textarea
          id="options-codes"
          v-model="typed"
          class="input mono"
          rows="4"
          spellcheck="false"
          placeholder="CS468&#10;CS469 + CS470"
          data-test="options-codes"
          :aria-invalid="problem?.fields.options ? 'true' : undefined"
          :aria-describedby="['options-hint', problem?.fields.options && 'options-error'].filter(Boolean).join(' ')"
        ></textarea>
        <p id="options-hint" class="hint">{{ text.optionsHint }}</p>
        <FieldErrors id="options-error" :errors="problem?.fields.options" :english="problem?.english" />
      </div>
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : m.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
