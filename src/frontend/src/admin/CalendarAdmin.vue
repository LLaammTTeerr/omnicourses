<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { EVENT_KIND_ICONS, eventTitle, otherEventTitle, spanIn } from '../calendar/present.js';
import ExternalLink from '../components/ExternalLink.vue';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { formatDate, LANGUAGES, useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { useToast } from '../shell/toast.js';
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchProgramCalendar,
  updateCalendarEvent,
  type CalendarEvent,
} from './api.js';
import CalendarEventDialog from './CalendarEventDialog.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import {
  CALENDAR_EVENT_FIELDS,
  calendarEventChanges,
  calendarEventMatches,
  newCalendarEventBody,
  type CalendarEventValues,
} from './forms.js';
import { ADMIN_MESSAGES } from './messages.js';
import { describeProblem } from './problem.js';
import { useSavedDocument } from './saved-document.js';
import { reloadProgramsOnGrantChange, useProgramPicker } from './store.js';
import SortHeader from './SortHeader.vue';
import { isRowClick, keepSelectionInCell, useSortedTable } from './table.js';
import { useAdminDialog, type WriteOutcome } from './write.js';

const locale = useLocale();
const toast = useToast();
const m = useMessages(ADMIN_MESSAGES);
const text = computed(() => m.value.calendar);

const picker = useProgramPicker('the programs to administer');
const { programList, programsStatus, loadPrograms, picked, program } = picker;
const heading = ref<HTMLHeadingElement | null>(null);
const retryPrograms = runThenFocus(loadPrograms, heading);
reloadProgramsOnGrantChange(picker);
void loadPrograms();

interface Scope {
  programId: string;
  programCode: string;
}
const scope = computed<Scope | null>(() => (program.value ? { programId: program.value.id, programCode: program.value.code } : null));
const { document: calendar, status, stale, staleness, onScreen, readSaved, load, showSaved } = useSavedDocument({
  scope,
  scopeKey: (of: Scope) => of.programId,
  read: (of: Scope) => fetchProgramCalendar(of.programCode),
  what: 'the academic calendar',
  reloadId: 'calendar-reload',
});
const retryCalendar = runThenFocus(load, heading);

async function reloadStale(): Promise<void> {
  await showSaved();
  if (!stale.value) await focusOnceRendered(heading);
}

const events = computed(() => calendar.value?.events ?? []);
const titleIn = (event: CalendarEvent) => eventTitle(event, locale.lang);
const otherTitle = (event: CalendarEvent) => otherEventTitle(event, locale.lang);
const datesOf = (event: CalendarEvent) => spanIn(event, (iso) => formatDate(iso, locale.lang));

const dayOf = (event: CalendarEvent) => Number(event.startsOn.slice(-2));
const monthOf = (event: CalendarEvent) => new Date(`${event.startsOn}T00:00:00`).toLocaleDateString(LANGUAGES[locale.lang].tag, { month: 'short' });
const termOf = (event: CalendarEvent) => (event.term === null ? text.value.wholeYear(event.academicYear) : text.value.term(event.term, event.academicYear));

const { query, sortBy, ariaSort, shown } = useSortedTable({
  rows: () => events.value,
  searchText: (event) => [event.title, event.titleEn, event.notes, text.value.kinds[event.kind], termOf(event)].join(' '),
  sortValues: {
    title: titleIn,
    kind: (event) => text.value.kinds[event.kind],
    term: (event) => `${event.academicYear} ${event.term ?? 0}`,
    dates: (event) => event.startsOn,
  },
});

type Ask = { type: 'event'; event: CalendarEvent | null } | { type: 'delete-event'; event: CalendarEvent };
const notice = ref(false);
const asking = useAdminDialog<Ask & { at: Scope }>({
  fallback: 'add-event',
  notice,
  stale: staleness,
});
const { dialog, writes: dialogWrites, busy, cancel, close, recheck: recheckDialog } = asking;

function open(next: Ask, from: Event): void {
  const at = scope.value;
  if (!at || stale.value) return;
  notice.value = false;
  asking.open({ ...next, at }, from);
}

const finish = (result: WriteOutcome<unknown>, saved: string): Promise<boolean> =>
  asking.finish(result, saved, { before: () => (result.outcome === 'saved' ? showSaved() : undefined) });

function openRow(event: CalendarEvent, click: MouseEvent): void {
  if (isRowClick(click)) open({ type: 'event', event }, click);
}

async function saveEvent(entered: CalendarEventValues): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'event') return;
  const { at } = current;
  const title = entered.title.trim();
  if (current.event) {
    const { id } = current.event;
    const body = calendarEventChanges(current.event, entered);
    if (Object.keys(body).length === 0) {
      await close();
      toast.show(text.value.noChange);
      return;
    }
    const result = await dialogWrites.send(
      () => updateCalendarEvent(at.programId, id, body),
      async () => {
        const found = (await readSaved(at)).events.find((item) => item.id === id);
        return found !== undefined && calendarEventMatches(found, entered);
      },
      body,
    );
    await finish(result, text.value.saved(title));
    return;
  }
  const before = new Set(onScreen(at) ? events.value.map((item) => item.id) : []);
  const body = newCalendarEventBody(entered);
  const result = await dialogWrites.send(
    () => createCalendarEvent(at.programId, body),
    async () => (await readSaved(at)).events.some((item) => !before.has(item.id) && calendarEventMatches(item, entered)),
    body,
  );
  await finish(result, text.value.created(title));
}

async function removeEvent(): Promise<void> {
  const current = dialog.value;
  if (current?.type !== 'delete-event') return;
  const { at, event } = current;
  const label = titleIn(event);
  const result = await dialogWrites.send(
    () => deleteCalendarEvent(at.programId, event.id),
    async () => !(await readSaved(at)).events.some((item) => item.id === event.id),
  );
  await finish(result, text.value.deleted(label));
}

const eventProblem = computed(() => describeProblem(dialogWrites.problem.value, m.value, CALENDAR_EVENT_FIELDS, m.value.calendar.fields));
const confirmProblem = computed(() => describeProblem(dialogWrites.problem.value, m.value));

function pickProgram(programId: string): void {
  picked.value = { programId, curriculumId: null };
}
watch(
  () => program.value?.id,
  () => {
    notice.value = false;
    void load();
  },
  { immediate: true },
);
</script>

<template>
  <section class="admin-section" aria-labelledby="calendar-admin-title">
    <h2 id="calendar-admin-title" ref="heading" class="sr-only" tabindex="-1">{{ text.heading }}</h2>

    <LoadSwap :status="programsStatus === 'idle' ? 'loading' : programsStatus" :failed-text="text.programsFailed" :data-test="programsStatus === 'failed' ? 'programs-failed' : undefined" @retry="retryPrograms">
      <template #skeleton><Skeleton shape="block" height="64px" /></template>
      <EmptyState v-if="!program" icon="lock" :title="text.noPrograms" data-test="no-programs" />
      <div v-else class="admin-section">
      <div class="admin-banner">
        <div class="field">
          <span class="label">{{ text.program }}</span>
          <SelectMenu
            :model-value="program.id"
            :aria-label="text.program"
            :options="(programList ?? []).map((item) => ({ value: item.id, label: `${item.code} · ${item.nameVi}` }))"
            data-test="admin-program"
            @update:model-value="pickProgram"
          />
        </div>
      </div>

      <LoadSwap :status="status" :failed-text="text.loadFailed" :data-test="status === 'failed' ? 'calendar-failed' : undefined" @retry="retryCalendar">
        <template #skeleton><Skeleton shape="row" :count="6" :columns="4" /></template>
        <div v-if="calendar" class="admin-section">
        <StatusRegion>
          <p v-if="notice" class="callout ok" data-test="admin-notice"><Icon name="check" /><span>{{ m.problem.confirmed }}</span></p>
        </StatusRegion>
        <p v-if="stale" class="callout warn" role="alert" data-test="calendar-stale">
          <Icon name="alert" /><span>{{ m.stale }} <button id="calendar-reload" class="btn sm" type="button" data-test="calendar-reload" @click="reloadStale">{{ m.reload }}</button></span>
        </p>

        <section class="card flush" aria-labelledby="calendar-events-title">
          <div :class="events.length ? 'card-head' : 'sr-only'">
            <h3 id="calendar-events-title" data-test="events-title">{{ text.eventsTitle(events.length) }}</h3>
            <div v-if="events.length" class="head-acts">
              <span class="search search-field"><Icon name="search" size="sm" /><input v-model="query" class="input" type="search" autocomplete="off" :aria-label="text.searchEvents" :placeholder="text.searchEvents" data-test="event-filter" /></span>
              <button id="add-event" class="btn sm" type="button" :disabled="stale" data-test="add-event" @click="open({ type: 'event', event: null }, $event)">
                <Icon name="plus" size="sm" />{{ text.addEvent }}
              </button>
            </div>
          </div>

          <EmptyState v-if="events.length === 0" icon="calendar" :title="text.noEvents" data-test="no-events">
            <button id="add-event" class="btn primary" type="button" :disabled="stale" data-test="add-event" @click="open({ type: 'event', event: null }, $event)"><Icon name="plus" size="sm" />{{ text.addEvent }}</button>
          </EmptyState>
          <EmptyState v-else-if="shown.length === 0" icon="search" :title="text.noMatch(query.trim())" data-test="no-match">
            <button class="btn sm" type="button" @click="query = ''">{{ text.clearSearch }}</button>
          </EmptyState>
          <div v-else class="table-wrap long">
            <table class="table admin-cards admin-events" @pointerdown="keepSelectionInCell">
              <thead>
                <tr>
                  <SortHeader :label="text.columns.title" :order="ariaSort('title')" @sort="sortBy('title')" />
                  <SortHeader :label="text.columns.kind" :order="ariaSort('kind')" @sort="sortBy('kind')" />
                  <SortHeader :label="text.columns.term" :order="ariaSort('term')" @sort="sortBy('term')" />
                  <SortHeader :label="text.columns.dates" :order="ariaSort('dates')" @sort="sortBy('dates')" />
                  <th scope="col"><span class="sr-only">{{ text.columns.actions }}</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="event in shown" :key="event.id" class="clickable" data-test="event-row" :data-event-id="event.id" :data-kind="event.kind" @click="openRow(event, $event)">
                  <th scope="row">
                    <div class="event-head">
                    <span class="day" aria-hidden="true"><b>{{ dayOf(event) }}</b>{{ monthOf(event) }}</span>
                    <div class="event-words">
                    <span class="event-title">{{ titleIn(event) }}</span>
                    <span v-if="otherTitle(event)" class="small t3 sub">{{ otherTitle(event) }}</span>
                    <p v-if="event.notes" class="small t2 notes" data-test="event-notes">{{ event.notes }}</p>
                    <ExternalLink v-if="event.sourceUrl" class="link small source" :href="event.sourceUrl" data-test="event-source">{{ text.sourceLink }}</ExternalLink>
                    </div>
                    </div>
                  </th>
                  <td data-own-selection data-test="event-kind" :data-kind="event.kind" :data-label="text.columns.kind">
                    <span class="chip"><Icon :name="EVENT_KIND_ICONS[event.kind]" size="sm" />{{ text.kinds[event.kind] }}</span>
                  </td>
                  <td data-own-selection data-test="event-term" :data-label="text.columns.term">
                    {{ termOf(event) }}
                  </td>
                  <td class="dates" data-own-selection data-test="event-dates" :data-starts-on="event.startsOn" :data-ends-on="event.endsOn" :data-label="text.columns.dates">
                    {{ datesOf(event) }}
                  </td>
                  <td class="r acts">
                    <div class="row-acts">
                      <button
                        class="btn sm ghost icon-only"
                        type="button"
                        :disabled="stale"
                        :aria-label="text.editLabel(titleIn(event))"
                        :title="text.editLabel(titleIn(event))"
                        data-test="event-edit"
                        @click="open({ type: 'event', event }, $event)"
                      >
                        <Icon name="edit" size="sm" />
                      </button>
                      <button
                        class="btn sm ghost icon-only remove"
                        type="button"
                        :disabled="stale"
                        :aria-label="text.deleteLabel(titleIn(event))"
                        :title="text.deleteLabel(titleIn(event))"
                        data-test="event-delete"
                        @click="open({ type: 'delete-event', event }, $event)"
                      >
                        <Icon name="trash" size="sm" />
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        </div>
      </LoadSwap>
      </div>
    </LoadSwap>

    <CalendarEventDialog
      :open="dialog?.type === 'event'"
      :event="dialog?.type === 'event' ? dialog.event : null"
      :busy="busy"
      :problem="eventProblem"
      @close="cancel"
      @save="saveEvent"
      @reload="recheckDialog"
    />
    <ConfirmDialog
      :open="dialog?.type === 'delete-event'"
      :title="dialog?.type === 'delete-event' ? text.deleteTitle(titleIn(dialog.event)) : ''"
      :body="dialog?.type === 'delete-event' ? text.deleteBody(dialog.at.programCode) : ''"
      :confirm="text.deleteConfirm"
      :busy="busy"
      :problem="confirmProblem"
      @close="cancel"
      @confirm="removeEvent"
      @reload="recheckDialog"
    />
  </section>
</template>

<style scoped>
.admin-banner .field { max-width: 420px; }
.admin-section .card-head .head-acts { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; }
.search { width: 220px; }
.event-head { display: flex; gap: 12px; align-items: center; }
.event-words { min-width: 0; }
.day { flex: none; min-width: 60px; white-space: nowrap; display: grid; justify-items: center; padding: 4px; border-radius: var(--r-xs); background: var(--surface-3); font-size: var(--fs-xs); color: var(--ink-2); font-weight: 400; }
.day b { font-size: var(--fs-lg); color: var(--ink); line-height: 1.2; font-variant-numeric: tabular-nums; }
.admin-events .event-title { display: block; overflow-wrap: anywhere; }
.admin-events .sub { display: block; font-weight: 400; margin-top: 2px; overflow-wrap: anywhere; }
.admin-events .notes { font-weight: 400; white-space: pre-line; margin-top: 4px; max-width: 60ch; overflow-wrap: anywhere; }
.admin-events .source { display: inline-block; margin-top: 4px; }
.admin-events .dates { font-variant-numeric: tabular-nums; white-space: nowrap; }
@media (max-width: 760px) {
  .admin-section .card-head .head-acts { flex: 1 1 100%; min-width: 0; flex-wrap: nowrap; }
  .head-acts .search { flex: 1 1 0; width: auto; min-width: 0; }
  .head-acts .btn { flex: none; }
  .admin-events [data-test="event-kind"] .chip { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
  .admin-events .dates { white-space: normal; }
}
</style>
