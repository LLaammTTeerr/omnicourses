<script setup lang="ts">
import { REQUIREMENT_GROUP_KINDS, type RequirementGroup } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import AdminFormDialog from './AdminFormDialog.vue';
import AdminTextField from './AdminTextField.vue';
import FieldErrors from './FieldErrors.vue';
import { groupValues, useValuesOnOpen, type GROUP_FIELDS, type GroupValues } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { fieldDescription, fieldInvalid, type ProblemView } from './problem.js';

const props = defineProps<{ open: boolean; group: RequirementGroup | null; busy: boolean; problem: ProblemView<(typeof GROUP_FIELDS)[number]> | null }>();
const emit = defineEmits<{ close: []; save: [values: GroupValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);

const values = useValuesOnOpen(() => props.open, () => groupValues(props.group));
</script>

<template>
  <AdminFormDialog
    name="group-dialog"
    :open="open"
    :title="group ? m.curriculum.groupEdit(group.name) : m.curriculum.groupNew"
    :busy="busy"
    :problem="problem"
    data-test="group-dialog"
    @close="emit('close')"
    @submit="emit('save', { ...values })"
    @reload="emit('reload')"
  >
    <AdminTextField
      v-model="values.name"
      prefix="group"
      field="name"
      :label="m.curriculum.groupName"
      :hint="m.curriculum.groupNameHint"
      :problem="problem"
      autocomplete="off"
      autofocus
      data-test="group-name"
    />
    <fieldset class="field admin-choices" :aria-describedby="fieldDescription(problem, 'group', 'kind', 'group-kind-hint')">
      <legend>{{ m.curriculum.groupKind }}</legend>
      <label v-for="option in REQUIREMENT_GROUP_KINDS" :key="option" class="check">
        <input v-model="values.kind" type="radio" name="group-kind" :value="option" :data-test="`group-kind-${option}`" />{{ m.curriculum.kinds[option] }}
      </label>
      <p id="group-kind-hint" class="hint">{{ m.curriculum.groupKindHint }}</p>
      <FieldErrors id="group-kind-error" :problem="problem" field="kind" />
    </fieldset>
    <div class="field">
      <label for="group-notes">{{ m.curriculum.groupNotes }}</label>
      <textarea
        id="group-notes"
        v-model="values.officialNotes"
        class="input"
        rows="3"
        data-test="group-notes"
        :aria-invalid="fieldInvalid(problem, 'officialNotes')"
        :aria-describedby="['group-notes-hint', problem?.fields.officialNotes && 'group-notes-error'].filter(Boolean).join(' ')"
      ></textarea>
      <p id="group-notes-hint" class="hint">{{ m.curriculum.groupNotesHint }}</p>
      <FieldErrors id="group-notes-error" :problem="problem" field="officialNotes" />
    </div>
    <p class="hint" data-test="group-totals">{{ m.curriculum.totalsReadOnly }}</p>
  </AdminFormDialog>
</template>
