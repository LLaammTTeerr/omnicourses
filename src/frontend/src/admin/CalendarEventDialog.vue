<script setup lang="ts">
import { computed } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import { TERM_NUMBERS } from '../terms.js';
import AdminTextField from './AdminTextField.vue';
import { CALENDAR_EVENT_KINDS, type CalendarEvent } from './api.js';
import FieldErrors from './FieldErrors.vue';
import { calendarEventValues, useValuesOnOpen, type CalendarEventField, type CalendarEventValues } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { fieldDescription, fieldInvalid, type ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

const props = defineProps<{ open: boolean; event: CalendarEvent | null; busy: boolean; problem: ProblemView<CalendarEventField> | null }>();
const emit = defineEmits<{ close: []; save: [values: CalendarEventValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.calendar);

const values = useValuesOnOpen(() => props.open, () => calendarEventValues(props.event));
</script>

<template>
  <ModalDialog :open="open" labelledby="calendar-event-dialog-title" :busy="busy" data-test="calendar-event-dialog" @close="emit('close')">
    <h2 id="calendar-event-dialog-title">{{ event ? text.dialogEdit(event.title) : text.dialogNew }}</h2>
    <form class="admin-form" novalidate @submit.prevent="emit('save', { ...values })">
      <AdminTextField
        v-model="values.title"
        prefix="calendar"
        field="title"
        :label="text.fields.title"
        :hint="text.titleHint"
        :problem="problem"
        autocomplete="off"
        autofocus
        data-test="event-title"
      />

      <AdminTextField
        v-model="values.titleEn"
        prefix="calendar"
        field="titleEn"
        :label="text.fields.titleEn"
        :hint="text.titleEnHint"
        :problem="problem"
        autocomplete="off"
        lang="en"
        data-test="event-titleEn"
      />

      <div class="calendar-row">
        <div class="field">
          <label for="calendar-kind">{{ text.fields.kind }}</label>
          <select
            id="calendar-kind"
            v-model="values.kind"
            class="select"
            data-test="event-kind-input"
            :aria-invalid="fieldInvalid(problem, 'kind')"
            :aria-describedby="fieldDescription(problem, 'calendar', 'kind')"
          >
            <option value="">{{ text.pickKind }}</option>
            <option v-for="option in CALENDAR_EVENT_KINDS" :key="option" :value="option">{{ text.kinds[option] }}</option>
          </select>
          <FieldErrors id="calendar-kind-error" :problem="problem" field="kind" />
        </div>

        <div class="field">
          <label for="calendar-term">{{ text.fields.term }}</label>
          <select
            id="calendar-term"
            v-model="values.term"
            class="select"
            data-test="event-term-input"
            :aria-invalid="fieldInvalid(problem, 'term')"
            :aria-describedby="fieldDescription(problem, 'calendar', 'term')"
          >
            <option value="">{{ text.wholeYearOption }}</option>
            <option v-for="number in TERM_NUMBERS" :key="number" :value="String(number)">{{ text.termOption(number) }}</option>
          </select>
          <FieldErrors id="calendar-term-error" :problem="problem" field="term" />
        </div>
      </div>

      <AdminTextField
        v-model="values.academicYear"
        prefix="calendar"
        field="academicYear"
        :label="text.fields.academicYear"
        :hint="text.academicYearHint"
        :problem="problem"
        class="mono"
        inputmode="numeric"
        autocomplete="off"
        data-test="event-academicYear"
      />

      <div class="calendar-row">
        <AdminTextField
          v-model="values.startsOn"
          prefix="calendar"
          field="startsOn"
          :label="text.fields.startsOn"
          :problem="problem"
          class="mono"
          type="date"
          data-test="event-startsOn"
        />

        <AdminTextField
          v-model="values.endsOn"
          prefix="calendar"
          field="endsOn"
          :label="text.fields.endsOn"
          :hint="text.endsOnHint"
          :problem="problem"
          class="mono"
          type="date"
          data-test="event-endsOn"
        />
      </div>

      <AdminTextField
        v-model="values.sourceUrl"
        prefix="calendar"
        field="sourceUrl"
        :label="text.fields.sourceUrl"
        :hint="text.sourceUrlHint"
        :problem="problem"
        class="mono"
        type="url"
        autocomplete="off"
        spellcheck="false"
        data-test="event-sourceUrl"
      />

      <div class="field">
        <label for="calendar-notes">{{ text.fields.notes }}</label>
        <textarea
          id="calendar-notes"
          v-model="values.notes"
          class="input"
          rows="3"
          data-test="event-notes-input"
          :aria-invalid="fieldInvalid(problem, 'notes')"
          :aria-describedby="fieldDescription(problem, 'calendar', 'notes', 'calendar-notes-hint')"
        ></textarea>
        <p id="calendar-notes-hint" class="hint">{{ text.notesHint }}</p>
        <FieldErrors id="calendar-notes-error" :problem="problem" field="notes" />
      </div>

      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : m.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.calendar-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; align-items: start; }
</style>
