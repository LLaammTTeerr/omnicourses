<script setup lang="ts">
import { REQUIREMENT_GROUP_KINDS, type RequirementGroup } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import AdminFormDialog from './AdminFormDialog.vue';
import AdminTextField from './AdminTextField.vue';
import FieldErrors from './FieldErrors.vue';
import { groupValues, useDirty, useValuesOnOpen, type GROUP_FIELDS, type GroupValues } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { fieldDescription, fieldInvalid, type ProblemView } from './problem.js';

const props = defineProps<{ open: boolean; group: RequirementGroup | null; busy: boolean; problem: ProblemView<(typeof GROUP_FIELDS)[number]> | null }>();
const emit = defineEmits<{ close: []; save: [values: GroupValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);

const values = useValuesOnOpen(() => props.open, () => groupValues(props.group));
const dirty = useDirty(() => props.open, values);
</script>

<template>
  <AdminFormDialog
    name="group-dialog"
    :open="open"
    :title="group ? m.curriculum.groupEdit(group.name) : m.curriculum.groupNew"
    :save="group ? m.curriculum.groupSave : m.curriculum.addGroup"
    :dirty="dirty"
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
      :problem="problem"
      autocomplete="off"
      autofocus
      data-test="group-name"
    />
    <fieldset class="field admin-choices" :aria-describedby="fieldDescription(problem, 'group', 'kind')">
      <legend>{{ m.curriculum.groupKind }}</legend>
      <label v-for="option in REQUIREMENT_GROUP_KINDS" :key="option" class="radio">
        <input v-model="values.kind" type="radio" name="group-kind" :value="option" :data-test="`group-kind-${option}`" />{{ m.curriculum.kinds[option] }}
      </label>
      <FieldErrors id="group-kind-error" :problem="problem" field="kind" />
    </fieldset>
    <div class="field">
      <label for="group-notes">{{ m.curriculum.groupNotes }}<span class="optional"> {{ m.optional }}</span></label>
      <textarea
        id="group-notes"
        v-model="values.officialNotes"
        class="input"
        rows="3"
        data-test="group-notes"
        :aria-invalid="fieldInvalid(problem, 'officialNotes')"
        :aria-describedby="problem?.fields.officialNotes ? 'group-notes-error' : undefined"
      ></textarea>
      <FieldErrors id="group-notes-error" :problem="problem" field="officialNotes" />
    </div>
  </AdminFormDialog>
</template>
