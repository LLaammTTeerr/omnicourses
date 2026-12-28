<script setup lang="ts">
import { computed } from 'vue';
import DateField from '../components/DateField.vue';
import SelectMenu from '../components/SelectMenu.vue';
import { useMessages } from '../locale.js';
import { TERM_NUMBERS } from '../terms.js';
import AdminFormDialog from './AdminFormDialog.vue';
import AdminTextField from './AdminTextField.vue';
import { CALENDAR_EVENT_KINDS, type CalendarEvent } from './api.js';
import FieldErrors from './FieldErrors.vue';
import { calendarEventValues, useDirty, useValuesOnOpen, type CalendarEventField, type CalendarEventValues } from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { fieldDescription, fieldInvalid, type ProblemView } from './problem.js';

const YEARS_BACK = 1;
const YEARS_AHEAD = 4;

const props = defineProps<{ open: boolean; event: CalendarEvent | null; busy: boolean; problem: ProblemView<CalendarEventField> | null }>();
const emit = defineEmits<{ close: []; save: [values: CalendarEventValues]; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.calendar);

const values = useValuesOnOpen(() => props.open, () => calendarEventValues(props.event));
const dirty = useDirty(() => props.open, values);
const kind = computed({ get: () => values.kind || undefined, set: (picked) => (values.kind = picked ?? '') });
const kindOptions = computed(() => CALENDAR_EVENT_KINDS.map((option) => ({ value: option, label: text.value.kinds[option] })));
const academicYear = computed({ get: () => values.academicYear || undefined, set: (picked) => (values.academicYear = picked ?? '') });
const yearOptions = computed(() => {
  const thisYear = new Date().getFullYear();
  const offered = Array.from({ length: YEARS_BACK + 1 + YEARS_AHEAD }, (_, i) => thisYear - YEARS_BACK + i);
  const own = props.event?.academicYear;
  const years = own === undefined || offered.includes(own) ? offered : [...offered, own].sort((a, b) => a - b);
  return years.map((year) => ({ value: String(year), label: text.value.academicYearSpan(year) }));
});
const termOptions = computed(() => [
  { value: '' as CalendarEventValues['term'], label: text.value.wholeYearOption },
  ...TERM_NUMBERS.map((number) => ({ value: String(number) as CalendarEventValues['term'], label: text.value.termOption(number) })),
]);
</script>

<template>
  <AdminFormDialog
    name="calendar-event-dialog"
    :open="open"
    :title="event ? text.dialogEdit(event.title) : text.dialogNew"
    :save="event ? text.eventSave : text.addEvent"
    variant="drawer"
    :dirty="dirty"
    :busy="busy"
    :problem="problem"
    data-test="calendar-event-dialog"
    @close="emit('close')"
    @submit="emit('save', { ...values })"
    @reload="emit('reload')"
  >
    <div class="calendar-row">
      <AdminTextField
        v-model="values.title"
        prefix="calendar"
        field="title"
        :label="text.fields.title"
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
        optional
        :problem="problem"
        autocomplete="off"
        lang="en"
        data-test="event-titleEn"
      />
    </div>

    <div class="calendar-row">
      <div class="field">
        <span class="label">{{ text.fields.kind }}</span>
        <SelectMenu id="calendar-kind" v-model="kind" :placeholder="text.pickKind" :aria-label="text.fields.kind" :options="kindOptions" :aria-invalid="fieldInvalid(problem, 'kind')" :aria-describedby="fieldDescription(problem, 'calendar', 'kind')" data-test="event-kind-input" />
        <FieldErrors id="calendar-kind-error" :problem="problem" field="kind" />
      </div>

      <div class="field">
        <span class="label">{{ text.fields.term }}</span>
        <SelectMenu id="calendar-term" v-model="values.term" :aria-label="text.fields.term" :options="termOptions" :aria-invalid="fieldInvalid(problem, 'term')" :aria-describedby="fieldDescription(problem, 'calendar', 'term')" data-test="event-term-input" />
        <FieldErrors id="calendar-term-error" :problem="problem" field="term" />
      </div>
    </div>

    <div class="field">
      <span class="label">{{ text.fields.academicYear }}</span>
      <SelectMenu id="calendar-academicYear" v-model="academicYear" :placeholder="text.pickYear" :aria-label="text.fields.academicYear" :options="yearOptions" :aria-invalid="fieldInvalid(problem, 'academicYear')" :aria-describedby="fieldDescription(problem, 'calendar', 'academicYear')" data-test="event-academicYear" />
      <FieldErrors id="calendar-academicYear-error" :problem="problem" field="academicYear" />
    </div>

    <div class="calendar-row">
      <div class="field">
        <label for="calendar-startsOn">{{ text.fields.startsOn }}</label>
        <DateField id="calendar-startsOn" v-model="values.startsOn" :aria-invalid="fieldInvalid(problem, 'startsOn')" :aria-describedby="fieldDescription(problem, 'calendar', 'startsOn')" data-test="event-startsOn" />
        <FieldErrors id="calendar-startsOn-error" :problem="problem" field="startsOn" />
      </div>

      <div class="field">
        <label for="calendar-endsOn">{{ text.fields.endsOn }}<span class="optional"> {{ m.optional }}</span></label>
        <DateField id="calendar-endsOn" v-model="values.endsOn" :aria-invalid="fieldInvalid(problem, 'endsOn')" :aria-describedby="fieldDescription(problem, 'calendar', 'endsOn')" data-test="event-endsOn" />
        <FieldErrors id="calendar-endsOn-error" :problem="problem" field="endsOn" />
      </div>
    </div>

    <AdminTextField
      v-model="values.sourceUrl"
      prefix="calendar"
      field="sourceUrl"
      :label="text.fields.sourceUrl"
      optional
      placeholder="https://"
      :problem="problem"
      class="mono"
      type="url"
      autocomplete="off"
      spellcheck="false"
      data-test="event-sourceUrl"
    />

    <div class="field">
      <label for="calendar-notes">{{ text.fields.notes }}<span class="optional"> {{ m.optional }}</span></label>
      <textarea
        id="calendar-notes"
        v-model="values.notes"
        class="input"
        rows="3"
        data-test="event-notes-input"
        :aria-invalid="fieldInvalid(problem, 'notes')"
        :aria-describedby="fieldDescription(problem, 'calendar', 'notes')"
      ></textarea>
      <FieldErrors id="calendar-notes-error" :problem="problem" field="notes" />
    </div>
  </AdminFormDialog>
</template>

<style scoped>
.calendar-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; align-items: start; }
</style>
