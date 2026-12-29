<script setup lang="ts">
import { computed } from 'vue';
import SelectMenu from '../components/SelectMenu.vue';
import type { CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { TERM_NUMBERS } from '../terms.js';
import AdminFormDialog from './AdminFormDialog.vue';
import type { RegistrationRuleBody } from './api.js';
import FieldErrors from './FieldErrors.vue';
import { registrationBody, registrationValues, useDirty, useValuesOnOpen, type REGISTRATION_FIELDS } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import { academicYearOptions } from './years.js';

const YEARS_BACK = 6;
const YEARS_AHEAD = 4;

type RegistrationField = (typeof REGISTRATION_FIELDS)[number];

const props = defineProps<{ open: boolean; course: CurriculumCourse | null; busy: boolean; problem: ProblemView<RegistrationField> | null }>();
const emit = defineEmits<{ close: []; save: [rule: RegistrationRuleBody | null]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.curriculum);

const values = useValuesOnOpen(() => props.open, () => registrationValues(props.course?.registrationRule ?? null));
const dirty = useDirty(() => props.open, values);
const termOptions = computed(() => TERM_NUMBERS.map((term) => ({ value: term as number, label: text.value.term(term) })));
const fromYear = computed({ get: () => values.fromYear || undefined, set: (picked) => (values.fromYear = picked ?? '') });
const yearOptions = computed(() => academicYearOptions({ back: YEARS_BACK, ahead: YEARS_AHEAD, own: props.course?.registrationRule?.creditMinimum?.from.year, label: text.value.academicYear }));
const errorOf = (field: RegistrationField) => (props.problem?.fields[field] ? `registration-${field}-error` : undefined);
</script>

<template>
  <AdminFormDialog
    name="registration"
    :open="open"
    :title="course ? text.registrationTitle(course.code) : ''"
    :save="text.registrationSave"
    :dirty="dirty"
    :busy="busy"
    :problem="problem"
    data-test="registration-dialog"
    @close="emit('close')"
    @submit="emit('save', registrationBody(values))"
    @reload="emit('reload')"
  >
    <div class="field">
      <label class="check"><input v-model="values.hasEarliest" type="checkbox" :aria-describedby="errorOf('earliest')" data-test="has-earliest" />{{ text.hasEarliest }}</label>
      <div v-if="values.hasEarliest" class="registration-row">
        <div class="field">
          <label for="registration-year-of-study">{{ text.yearOfStudy }}</label>
          <input id="registration-year-of-study" v-model="values.yearOfStudy" class="input mono" inputmode="numeric" autocomplete="off" data-test="year-of-study" />
        </div>
        <div class="field">
          <span class="label">{{ text.earliestTerm }}</span>
          <SelectMenu id="registration-earliest-term" v-model="values.earliestTerm" :aria-label="text.earliestTerm" :options="termOptions" data-test="earliest-term" />
        </div>
      </div>
      <FieldErrors id="registration-earliest-error" :problem="problem" field="earliest" />
    </div>

    <div class="field">
      <label class="check"><input v-model="values.hasCreditMinimum" type="checkbox" :aria-describedby="errorOf('creditMinimum')" data-test="has-credit-minimum" />{{ text.hasCreditMinimum }}</label>
      <div v-if="values.hasCreditMinimum" class="registration-row">
        <div class="field">
          <label for="registration-credits">{{ text.credits }}</label>
          <input id="registration-credits" v-model="values.credits" class="input mono" inputmode="numeric" autocomplete="off" data-test="credits" />
        </div>
        <div class="field">
          <span class="label">{{ text.fromYear }}</span>
          <SelectMenu id="registration-from-year" v-model="fromYear" :aria-label="text.fromYear" :options="yearOptions" :placeholder="text.pickYear" data-test="from-year" />
        </div>
        <div class="field">
          <span class="label">{{ text.fromTerm }}</span>
          <SelectMenu id="registration-from-term" v-model="values.fromTerm" :aria-label="text.fromTerm" :options="termOptions" data-test="from-term" />
        </div>
      </div>
      <FieldErrors id="registration-creditMinimum-error" :problem="problem" field="creditMinimum" />
    </div>

    <div class="field">
      <label class="check"><input v-model="values.isInternship" type="checkbox" :aria-describedby="errorOf('isInternship')" data-test="is-internship" />{{ text.isInternship }}</label>
      <FieldErrors id="registration-isInternship-error" :problem="problem" field="isInternship" />
    </div>

    <div class="field">
      <label for="registration-directly-after">{{ text.directlyAfterLabel }}<span class="optional"> {{ m.optional }}</span></label>
      <input id="registration-directly-after" v-model="values.directlyAfter" class="input mono" autocomplete="off" :aria-describedby="errorOf('directlyAfter')" data-test="directly-after" />
      <FieldErrors id="registration-directlyAfter-error" :problem="problem" field="directlyAfter" />
    </div>
  </AdminFormDialog>
</template>

<style scoped>
.registration-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; align-items: end; padding-left: 30px; }
</style>
