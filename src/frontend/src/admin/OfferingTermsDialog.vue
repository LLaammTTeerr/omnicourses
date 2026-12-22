<script setup lang="ts">
import type { CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { TERM_NUMBERS } from '../terms.js';
import AdminFormDialog from './AdminFormDialog.vue';
import FieldErrors from './FieldErrors.vue';
import { useValuesOnOpen } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';

const props = defineProps<{ open: boolean; course: CurriculumCourse | null; busy: boolean; problem: ProblemView<'terms'> | null }>();
const emit = defineEmits<{ close: []; save: [terms: number[]]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);

const values = useValuesOnOpen(() => props.open, () => ({ terms: [...(props.course?.offeringTerms ?? [])] }));
</script>

<template>
  <AdminFormDialog
    name="terms"
    :open="open"
    :title="course ? m.curriculum.termsTitle(course.code) : ''"
    :lead="m.curriculum.termsLead"
    :busy="busy"
    :problem="problem"
    data-test="terms-dialog"
    @close="emit('close')"
    @submit="emit('save', TERM_NUMBERS.filter((term) => values.terms.includes(term)))"
    @reload="emit('reload')"
  >
    <fieldset class="field admin-choices" :aria-describedby="['terms-hint', problem?.fields.terms && 'terms-error'].filter(Boolean).join(' ')">
      <legend>{{ m.curriculum.termsLegend }}</legend>
      <label v-for="term in TERM_NUMBERS" :key="term" class="check">
        <input v-model="values.terms" type="checkbox" :value="term" :data-test="`term-${term}`" />{{ m.curriculum.term(term) }}
      </label>
      <p id="terms-hint" class="hint">{{ m.curriculum.termsHint }}</p>
      <FieldErrors id="terms-error" :problem="problem" field="terms" />
    </fieldset>
  </AdminFormDialog>
</template>
