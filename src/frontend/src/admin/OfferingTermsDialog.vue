<script setup lang="ts">
import { computed } from 'vue';
import type { CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import { TERM_NUMBERS } from '../terms.js';
import AdminFormDialog from './AdminFormDialog.vue';
import FieldErrors from './FieldErrors.vue';
import { useDirty, useValuesOnOpen } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';

const props = defineProps<{ open: boolean; course: CurriculumCourse | null; count?: number; busy: boolean; problem: ProblemView<'terms'> | null }>();
const emit = defineEmits<{ close: []; save: [terms: number[]]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);

const values = useValuesOnOpen(() => props.open, () => ({ terms: [...(props.course?.offeringTerms ?? [])] }));
const dirty = useDirty(() => props.open, values);
const title = computed(() => (props.course ? m.value.curriculum.termsTitle(props.course.code) : props.count ? m.value.curriculum.termsTitleMany(props.count) : ''));
const nothingToSet = computed(() => props.course === null && values.terms.length === 0);
</script>

<template>
  <AdminFormDialog
    name="terms"
    :open="open"
    :title="title"
    :save="m.curriculum.termsSave"
    :blocked="nothingToSet"
    variant="drawer"
    :dirty="dirty"
    :busy="busy"
    :problem="problem"
    data-test="terms-dialog"
    @close="emit('close')"
    @submit="emit('save', TERM_NUMBERS.filter((term) => values.terms.includes(term)))"
    @reload="emit('reload')"
  >
    <fieldset class="field admin-choices" :aria-describedby="problem?.fields.terms ? 'terms-error' : undefined">
      <legend class="sr-only">{{ m.curriculum.termsLegend }}</legend>
      <label v-for="term in TERM_NUMBERS" :key="term" class="check">
        <input v-model="values.terms" type="checkbox" :value="term" :data-test="`term-${term}`" />{{ m.curriculum.term(term) }}
      </label>
      <FieldErrors id="terms-error" :problem="problem" field="terms" />
    </fieldset>
  </AdminFormDialog>
</template>
