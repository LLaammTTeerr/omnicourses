<script setup lang="ts">
import type { CurriculumCourse } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import AdminFormDialog from './AdminFormDialog.vue';
import FieldErrors from './FieldErrors.vue';
import { useDirty, useValuesOnOpen, type PrerequisiteChoice } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';

const STATES = ['not_recorded', 'none', 'list'] as const;

const props = defineProps<{ open: boolean; course: CurriculumCourse | null; busy: boolean; problem: ProblemView<'prerequisites'> | null }>();
const emit = defineEmits<{ close: []; save: [choice: PrerequisiteChoice]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);

const values = useValuesOnOpen(() => props.open, () => prerequisiteValues(props.course?.prerequisites ?? null));
const dirty = useDirty(() => props.open, values);

function prerequisiteValues(recorded: string[] | null): { state: (typeof STATES)[number]; codes: string; needCodes: boolean } {
  const state = recorded === null ? 'not_recorded' : recorded.length === 0 ? 'none' : 'list';
  return { state, codes: recorded?.join(', ') ?? '', needCodes: false };
}

const label = (value: (typeof STATES)[number]) => ({ not_recorded: m.value.curriculum.stateNotRecorded, none: m.value.curriculum.stateNone, list: m.value.curriculum.stateList })[value];

function save(): void {
  if (values.state !== 'list') return emit('save', { state: values.state });
  const codes = values.codes.split(/[\s,;]+/).filter(Boolean);
  values.needCodes = codes.length === 0;
  if (!values.needCodes) emit('save', { state: 'list', codes });
}
</script>

<template>
  <AdminFormDialog
    name="prerequisites"
    :open="open"
    :title="course ? m.curriculum.prerequisitesTitle(course.code) : ''"
    :save="m.curriculum.prerequisitesSave"
    variant="drawer"
    :dirty="dirty"
    :busy="busy"
    :problem="problem"
    data-test="prerequisites-dialog"
    @close="emit('close')"
    @submit="save"
    @reload="emit('reload')"
  >
    <fieldset class="field admin-choices">
      <legend class="sr-only">{{ m.curriculum.prerequisitesLegend }}</legend>
      <label v-for="option in STATES" :key="option" class="radio">
        <input v-model="values.state" type="radio" name="prerequisite-state" :value="option" :data-test="`prerequisite-state-${option}`" />{{ label(option) }}
      </label>
    </fieldset>
    <div v-if="values.state === 'list'" class="field">
      <label for="prerequisite-codes">{{ m.curriculum.prerequisiteCodes }}</label>
      <input
        id="prerequisite-codes"
        v-model="values.codes"
        class="input mono"
        autocomplete="off"
        spellcheck="false"
        placeholder="CS161, MTH251"
        data-test="prerequisite-codes"
        :aria-invalid="values.needCodes || problem?.fields.prerequisites ? 'true' : undefined"
        :aria-describedby="[values.needCodes && 'prerequisite-codes-needed', problem?.fields.prerequisites && 'prerequisite-codes-error'].filter(Boolean).join(' ') || undefined"
      />
      <p v-if="values.needCodes" id="prerequisite-codes-needed" class="field-msg" role="alert" data-test="prerequisite-codes-needed">{{ m.curriculum.prerequisiteCodesNeeded }}</p>
      <FieldErrors v-else id="prerequisite-codes-error" :problem="problem" field="prerequisites" />
    </div>
  </AdminFormDialog>
</template>
