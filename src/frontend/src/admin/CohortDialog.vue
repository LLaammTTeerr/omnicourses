<script setup lang="ts">
import { computed } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import AdminTextField from './AdminTextField.vue';
import type { CohortDetails } from './api.js';
import FieldErrors from './FieldErrors.vue';
import { cohortValues, useValuesOnOpen, type CohortField, type CohortValues } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { fieldDescription, fieldInvalid, type ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

const props = defineProps<{ open: boolean; programCode: string; cohort: CohortDetails | null; busy: boolean; problem: ProblemView<CohortField> | null }>();
const emit = defineEmits<{ close: []; save: [values: CohortValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.programs);

const values = useValuesOnOpen(() => props.open, () => cohortValues(props.cohort));

const TEXT_FIELDS = ['nameVi', 'nameEn', 'language'] as const;
const IDENTITY_HINT_ID = 'cohort-identity-hint';
const hints = computed<Partial<Record<CohortField, string>>>(() => ({ nameEn: text.value.blankHint, language: text.value.languageHint }));
</script>

<template>
  <ModalDialog :open="open" labelledby="cohort-dialog-title" :busy="busy" data-test="cohort-dialog" @close="emit('close')">
    <h2 id="cohort-dialog-title">{{ cohort ? text.cohortEdit(programCode, cohort.cohortYear) : text.cohortNew(programCode) }}</h2>
    <form class="admin-form" novalidate @submit.prevent="emit('save', { ...values })">
      <div class="cohort-identity">
        <AdminTextField
          v-model="values.cohortYear"
          prefix="cohort"
          field="cohortYear"
          :label="text.cohortFields.cohortYear"
          :hint="cohort ? undefined : text.cohortYearHint"
          :hint-id="cohort ? IDENTITY_HINT_ID : undefined"
          :problem="problem"
          inputmode="numeric"
          autocomplete="off"
          :readonly="cohort !== null"
          :autofocus="cohort === null"
          data-test="cohort-cohortYear"
        />
        <AdminTextField
          v-model="values.code"
          prefix="cohort"
          field="code"
          :label="text.cohortFields.code"
          :hint="cohort ? undefined : text.cohortCodeHint"
          :hint-id="cohort ? IDENTITY_HINT_ID : undefined"
          :problem="problem"
          class="mono"
          autocomplete="off"
          spellcheck="false"
          :readonly="cohort !== null"
          data-test="cohort-code"
        />
      </div>
      <p v-if="cohort" :id="IDENTITY_HINT_ID" class="hint">{{ text.identityFixed }}</p>
      <AdminTextField
        v-for="field in TEXT_FIELDS"
        :key="field"
        v-model="values[field]"
        prefix="cohort"
        :field="field"
        :label="text.cohortFields[field]"
        :hint="hints[field]"
        :problem="problem"
        autocomplete="off"
        :lang="field === 'nameEn' ? 'en' : undefined"
        :autofocus="cohort !== null && field === 'nameVi'"
        :data-test="`cohort-${field}`"
      />
      <div class="field">
        <label class="check"
          ><input
            id="cohort-offered"
            v-model="values.offered"
            type="checkbox"
            :aria-invalid="fieldInvalid(problem, 'offered')"
            :aria-describedby="fieldDescription(problem, 'cohort', 'offered', 'cohort-offered-hint')"
            data-test="cohort-offered"
          />{{ text.cohortFields.offered }}</label
        >
        <p id="cohort-offered-hint" class="hint">{{ text.offeredHint }}</p>
        <FieldErrors id="cohort-offered-error" :problem="problem" field="offered" />
      </div>
      <p class="hint" data-test="cohort-not-here">{{ text.cohortNotHere }}</p>
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : m.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.cohort-identity { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; align-items: start; }
</style>
