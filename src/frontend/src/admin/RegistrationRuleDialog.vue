<script setup lang="ts">
import { computed } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import type { CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { TERM_NUMBERS } from '../terms.js';
import type { RegistrationRuleBody } from './api.js';
import FieldErrors from './FieldErrors.vue';
import { registrationBody, registrationValues, useValuesOnOpen, type REGISTRATION_FIELDS } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

type RegistrationField = (typeof REGISTRATION_FIELDS)[number];

const props = defineProps<{ open: boolean; course: CurriculumCourse | null; busy: boolean; problem: ProblemView<RegistrationField> | null }>();
const emit = defineEmits<{ close: []; save: [rule: RegistrationRuleBody | null]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const values = useValuesOnOpen(() => props.open, () => registrationValues(props.course?.registrationRule ?? null));
const errorOf = (field: RegistrationField) => (props.problem?.fields[field] ? `registration-${field}-error` : undefined);
</script>

<template>
  <ModalDialog :open="open" labelledby="registration-title" describedby="registration-lead" :busy="busy" data-test="registration-dialog" @close="emit('close')">
    <h2 id="registration-title">{{ course ? text.registrationTitle(course.code) : '' }}</h2>
    <p id="registration-lead" class="t2 small">{{ text.registrationLead }}</p>
    <form class="admin-form" novalidate @submit.prevent="emit('save', registrationBody(values))">
      <div class="field">
        <label class="check"><input v-model="values.hasEarliest" type="checkbox" :aria-describedby="errorOf('earliest')" data-test="has-earliest" />{{ text.hasEarliest }}</label>
        <div v-if="values.hasEarliest" class="registration-row">
          <div class="field">
            <label for="registration-year-of-study">{{ text.yearOfStudy }}</label>
            <input id="registration-year-of-study" v-model="values.yearOfStudy" class="input mono" inputmode="numeric" autocomplete="off" aria-describedby="registration-year-of-study-hint" data-test="year-of-study" />
          </div>
          <div class="field">
            <label for="registration-earliest-term">{{ text.earliestTerm }}</label>
            <select id="registration-earliest-term" v-model="values.earliestTerm" class="select" data-test="earliest-term">
              <option v-for="term in TERM_NUMBERS" :key="term" :value="term">{{ text.term(term) }}</option>
            </select>
          </div>
          <p id="registration-year-of-study-hint" class="hint">{{ text.yearOfStudyHint }}</p>
        </div>
        <FieldErrors id="registration-earliest-error" :errors="problem?.fields.earliest" :english="problem?.english" />
      </div>

      <div class="field">
        <label class="check"><input v-model="values.hasCreditMinimum" type="checkbox" :aria-describedby="errorOf('creditMinimum')" data-test="has-credit-minimum" />{{ text.hasCreditMinimum }}</label>
        <div v-if="values.hasCreditMinimum" class="registration-row">
          <div class="field">
            <label for="registration-credits">{{ text.credits }}</label>
            <input id="registration-credits" v-model="values.credits" class="input mono" inputmode="numeric" autocomplete="off" data-test="credits" />
          </div>
          <div class="field">
            <label for="registration-from-year">{{ text.fromYear }}</label>
            <input id="registration-from-year" v-model="values.fromYear" class="input mono" inputmode="numeric" autocomplete="off" aria-describedby="registration-from-year-hint" data-test="from-year" />
          </div>
          <div class="field">
            <label for="registration-from-term">{{ text.fromTerm }}</label>
            <select id="registration-from-term" v-model="values.fromTerm" class="select" data-test="from-term">
              <option v-for="term in TERM_NUMBERS" :key="term" :value="term">{{ text.term(term) }}</option>
            </select>
          </div>
          <p id="registration-from-year-hint" class="hint">{{ text.fromYearHint }}</p>
        </div>
        <FieldErrors id="registration-creditMinimum-error" :errors="problem?.fields.creditMinimum" :english="problem?.english" />
      </div>

      <div class="field">
        <label class="check"><input v-model="values.isInternship" type="checkbox" aria-describedby="registration-internship-hint" data-test="is-internship" />{{ text.isInternship }}</label>
        <p id="registration-internship-hint" class="hint">{{ text.isInternshipHint }}</p>
        <FieldErrors id="registration-isInternship-error" :errors="problem?.fields.isInternship" :english="problem?.english" />
      </div>

      <div class="field">
        <label for="registration-directly-after">{{ text.directlyAfterLabel }}</label>
        <input id="registration-directly-after" v-model="values.directlyAfter" class="input mono" autocomplete="off" :aria-describedby="errorOf('directlyAfter')" data-test="directly-after" />
        <FieldErrors id="registration-directlyAfter-error" :errors="problem?.fields.directlyAfter" :english="problem?.english" />
      </div>
      <p class="hint">{{ text.registrationHint }}</p>
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : m.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.registration-row { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: end; }
.registration-row .hint { flex-basis: 100%; }
</style>
