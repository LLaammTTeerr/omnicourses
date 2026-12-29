<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import { vGlide } from '../components/glide.js';
import EmptyState from '../components/EmptyState.vue';
import ExternalLink from '../components/ExternalLink.vue';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import { useLocale, useMessages, writeDate } from '../locale.js';
import { stepIn } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import { saveFile } from '../save-file.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { academicYearOf, termName, vietnamDate } from '../terms.js';
import { CALENDAR_EVENT_KINDS, fetchAcademicCalendar, type CalendarEvent } from './api.js';
import {
  academicYearMonths,
  academicYearOfMonth,
  addDays,
  barsOver,
  datedTermWeeks,
  DAYS_IN_WEEK,
  dayOfMonth,
  daysFromTo,
  isWeekend,
  monthDays,
  monthStart,
  monthWeeks,
  mondayOf,
  sameMonth,
  sundayOf,
  termWeek,
  thursdayOf,
  weekBars,
  weekDays as daysOfWeek,
  type WeekBar,
} from './dates.js';
import { calendarDownload, CALENDAR_FILE_TYPE, eventsToSave } from './ics.js';
import { CALENDAR_MESSAGES } from './messages.js';
import { EVENT_KIND_ICONS, EVENT_KIND_PAINTS, eventTitle, isStudentAction, otherEventTitle, spanIn } from './present.js';

const UPCOMING_SHOWN = 4;
const EVENTS_SHOWN_PER_MONTH_DAY = 3;
const MIDDLE_COLUMN = Math.ceil(DAYS_IN_WEEK / 2);

const locale = useLocale();
const m = useMessages(CALENDAR_MESSAGES);
const toast = useToast();

const { status, data, reload } = useAsyncLoad('the academic calendar', fetchAcademicCalendar);
const events = computed(() => data.value?.events ?? []);
const program = computed(() => data.value?.program ?? null);

const today = ref(vietnamDate(new Date()));
const homeWeek = computed(() => mondayOf(today.value));
const homeMonth = computed(() => monthStart(today.value));
function readToday(): void {
  today.value = vietnamDate(new Date());
}
const chosenMode = ref<'week' | 'month' | null>(null);
const mode = computed(() => chosenMode.value ?? (data.value && events.value.length === 0 ? 'month' : 'week'));
const week = ref(homeWeek.value);
const month = ref(homeMonth.value);
let weekOpenedFromMonth: string | null = null;
const selectedId = ref<string | null>(null);

const weekDays = computed(() => daysOfWeek(week.value));
const lanesOf = (bars: readonly WeekBar[]) => Math.max(1, ...bars.map(({ lane }) => lane + 1));
const barsOfWeek = computed(() => weekBars(events.value, week.value));
const isShownInMonth = ({ lane }: WeekBar) => lane < EVENTS_SHOWN_PER_MONTH_DAY;
const monthRows = computed(() => {
  const days = monthDays(month.value);
  return Array.from({ length: days.length / DAYS_IN_WEEK }, (_, i) => {
    const monday = days[i * DAYS_IN_WEEK]!;
    const bars = weekBars(events.value, monday);
    const hidden = bars.filter((bar) => !isShownInMonth(bar));
    return { monday, bars: bars.filter(isShownInMonth), days: daysOfWeek(monday).map((day) => ({ day, hidden: barsOver(hidden, day).length })) };
  });
});
const placeOf = ({ column, span, lane }: WeekBar) => ({ '--column': column, '--span': span, '--lane': lane });
const paintOf = ({ event, beganEarlier, runsOn }: WeekBar) => [EVENT_KIND_PAINTS[event.kind], { cont: beganEarlier, 'runs-on': runsOn, on: event.id === selectedId.value }];

function weekOfTerm(monday: string) {
  for (const day of daysOfWeek(monday)) {
    const found = termWeek(day, events.value);
    if (found) return found;
  }
  return null;
}
const shownTermWeek = computed(() => weekOfTerm(week.value));

const weekRange = (monday: string) => `${m.value.day(monday)} – ${m.value.day(sundayOf(monday))}`;
const rangeLabel = computed(() => (mode.value === 'week' ? weekRange(week.value) : m.value.monthName(month.value)));
const subtitle = computed(() => {
  const found = mode.value === 'week' ? shownTermWeek.value : null;
  if (found) return `${termName(found.term, locale.lang)} · ${m.value.weekNumber(found.week)}`;
  return m.value.academicYear(mode.value === 'week' ? academicYearOf(thursdayOf(week.value)) : academicYearOfMonth(month.value));
});
const atHome = computed(() => (mode.value === 'week' ? week.value === homeWeek.value : month.value === homeMonth.value));

function turnTo(next: string): void {
  const shown = mode.value === 'week' ? week : month;
  const before = shown.value;
  shown.value = next;
  void nextTick(() => {
    showToday();
    if (next !== before) stepIn(scroller.value, next > before);
  });
}
function go(n: number): void {
  turnTo(mode.value === 'week' ? addDays(week.value, DAYS_IN_WEEK * n) : monthStart(month.value, n));
}
function goHome(): void {
  turnTo(mode.value === 'week' ? homeWeek.value : homeMonth.value);
  week.value = homeWeek.value;
  month.value = homeMonth.value;
}
const weekTouches = (monday: string, first: string) => sameMonth(monday, first) || sameMonth(sundayOf(monday), first);
function showWeekOfMonth(monday: string): void {
  week.value = monday;
  weekOpenedFromMonth = monday;
}
function setMode(next: 'week' | 'month'): void {
  if (next === 'month' && mode.value === 'week' && week.value !== weekOpenedFromMonth) month.value = monthStart(thursdayOf(week.value));
  if (next === 'week' && mode.value === 'month') showWeekOfMonth(weekTouches(homeWeek.value, month.value) ? homeWeek.value : monthWeeks(month.value)[0]!);
  chosenMode.value = next;
  void nextTick(showToday);
}

const scroller = ref<HTMLElement | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);

const retry = runThenFocus(reload, heading);
function centre(box: HTMLElement, cell: HTMLElement): void {
  box.scrollLeft += cell.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - cell.offsetWidth) / 2;
}
function showToday(): void {
  const box = scroller.value;
  if (!box || box.scrollWidth <= box.clientWidth) return;
  const cell = box.querySelector<HTMLElement>(`[data-day="${today.value}"]`);
  if (cell) centre(box, cell);
  else box.scrollLeft = 0;
}
watch(scroller, showToday, { flush: 'post' });

function openWeek(day: string): void {
  showWeekOfMonth(mondayOf(day));
  chosenMode.value = 'week';
  void focusOnceRendered(pickTrigger);
}

const pickerOpen = ref(false);
const pickWrap = ref<HTMLElement | null>(null);
const pickTrigger = ref<HTMLButtonElement | null>(null);
const pickerList = ref<HTMLElement | null>(null);
let opener: HTMLElement | null = null;
function weekItem(monday: string, weekNumber?: number) {
  const number = weekNumber ?? weekOfTerm(monday)?.week;
  return {
    key: monday,
    label: number ? m.value.weekNumber(number) : m.value.day(monday),
    range: weekRange(monday),
    selected: monday === week.value,
    now: monday === homeWeek.value,
  };
}
const monthItem = (first: string) => ({ key: first, label: m.value.monthName(first), range: '', selected: first === month.value, now: first === homeMonth.value });
const pickerItems = computed(() => {
  if (mode.value !== 'week') return academicYearMonths(academicYearOfMonth(month.value)).map(monthItem);
  const termWeeks = datedTermWeeks(shownTermWeek.value);
  return termWeeks ? termWeeks.map((monday, i) => weekItem(monday, i + 1)) : monthWeeks(monthStart(thursdayOf(week.value))).map((monday) => weekItem(monday));
});
const pickerOptions = () => [...(pickerList.value?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])];
async function openPicker(which: 'selected' | 'first' | 'last' = 'selected'): Promise<void> {
  pickerOpen.value = true;
  await nextTick();
  const options = pickerOptions();
  if (!options.length) return;
  const selectedIndex = pickerItems.value.findIndex((item) => item.selected);
  const index = which === 'first' ? 0 : which === 'last' ? options.length - 1 : selectedIndex >= 0 ? selectedIndex : 0;
  options[index]?.focus();
}
function closePicker(returnFocus = false): void {
  if (!pickerOpen.value) return;
  pickerOpen.value = false;
  if (returnFocus) pickTrigger.value?.focus();
}
function togglePicker(): void {
  if (pickerOpen.value) closePicker();
  else void openPicker();
}
function movePickerFocus(step: 1 | -1): void {
  const options = pickerOptions();
  if (!options.length) return;
  const current = options.indexOf(document.activeElement as HTMLButtonElement);
  const next = current < 0 ? (step === 1 ? 0 : options.length - 1) : (current + step + options.length) % options.length;
  options[next]?.focus();
}
function onTriggerKey(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (!pickerOpen.value) void openPicker('selected');
    else movePickerFocus(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (!pickerOpen.value) void openPicker('last');
    else movePickerFocus(-1);
  }
}
function onPickerKey(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    movePickerFocus(1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    movePickerFocus(-1);
  } else if (e.key === 'Home') {
    e.preventDefault();
    pickerOptions()[0]?.focus();
  } else if (e.key === 'End') {
    e.preventDefault();
    pickerOptions().at(-1)?.focus();
  }
}
function pick(key: string): void {
  turnTo(key);
  closePicker(true);
}

function addToMyCalendar(): void {
  const now = new Date();
  const file = calendarDownload(events.value, locale.lang, vietnamDate(now), now);
  if (!file) return;
  saveFile(new Blob([file.text], { type: CALENDAR_FILE_TYPE }), file.name);
  toast.show(m.value.saved(file.name));
}
const savable = computed(() => eventsToSave(events.value, vietnamDate(new Date())).length > 0);

const titleOf = (e: CalendarEvent) => eventTitle(e, locale.lang);
const otherTitle = (e: CalendarEvent) => otherEventTitle(e, locale.lang);
const termOf = (e: CalendarEvent) => (e.term === null ? m.value.wholeYear(e.academicYear) : m.value.term(e.term, e.academicYear));
const ongoing = (e: CalendarEvent) => e.startsOn <= today.value && e.endsOn >= today.value;
const isOneDay = (e: CalendarEvent) => e.startsOn === e.endsOn;
const dayThatMatters = (e: CalendarEvent) => (ongoing(e) ? e.endsOn : e.startsOn);

function timeLeft(e: CalendarEvent): string {
  const days = daysFromTo(today.value, dayThatMatters(e)) - 1;
  if (e.endsOn < today.value) return '';
  if (!ongoing(e)) return m.value.startsIn(days);
  return isOneDay(e) ? m.value.today : m.value.endsIn(days);
}

const shownDays = computed(() => (mode.value === 'week' ? weekDays.value : monthDays(month.value)));
const isShown = (e: CalendarEvent) => e.endsOn >= shownDays.value[0]! && e.startsOn <= shownDays.value.at(-1)!;
const upcoming = computed(() => events.value.filter((e) => e.startsOn > shownDays.value.at(-1)! && e.endsOn >= today.value).slice(0, UPCOMING_SHOWN));
const shownKinds = computed(() => CALENDAR_EVENT_KINDS.filter((kind) => events.value.some((e) => e.kind === kind && isShown(e))));
const selected = computed(() => events.value.find((e) => e.id === selectedId.value) ?? null);

function select(e: CalendarEvent, press: Event): void {
  opener = press.currentTarget instanceof HTMLElement ? press.currentTarget : null;
  selectedId.value = e.id;
  if (isShown(e)) return;
  if (mode.value === 'week') week.value = mondayOf(e.startsOn);
  else month.value = monthStart(e.startsOn);
}

const barOf = (id: string | null) => scroller.value?.querySelector<HTMLElement>(`[data-event-id="${id}"]`);
async function closeDetail(): Promise<void> {
  const closed = selectedId.value;
  selectedId.value = null;
  await nextTick();
  (opener?.isConnected ? opener : (barOf(closed) ?? pickTrigger.value))?.focus();
  opener = null;
}

const updatedOn = (e: CalendarEvent) => writeDate(new Date(e.updatedAt), locale.lang);

function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape') closePicker(true);
}
function onClick(e: MouseEvent): void {
  if (!pickWrap.value?.contains(e.target as Node)) closePicker();
}
function onPickerFocusOut(e: FocusEvent): void {
  if (!(e.relatedTarget instanceof Node) || !pickWrap.value?.contains(e.relatedTarget)) closePicker();
}
onMounted(() => {
  document.addEventListener('keydown', onKey);
  document.addEventListener('click', onClick);
  document.addEventListener('click', readToday, true);
  document.addEventListener('pointerover', readToday);
  document.addEventListener('visibilitychange', readToday);
});
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('click', onClick);
  document.removeEventListener('click', readToday, true);
  document.removeEventListener('pointerover', readToday);
  document.removeEventListener('visibilitychange', readToday);
});

usePageTitle(() => m.value.title);
</script>

<template>
  <div class="page cal-page">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
      <div v-if="program" class="head-actions">
        <div v-glide class="seg" role="group" :aria-label="m.view">
          <button type="button" :aria-pressed="mode === 'week'" data-test="tab-week" @click="setMode('week')">{{ m.week }}</button>
          <button type="button" :aria-pressed="mode === 'month'" data-test="tab-month" @click="setMode('month')">{{ m.month }}</button>
        </div>
        <button v-if="savable" class="btn action" type="button" data-test="save-calendar" @click="addToMyCalendar"><Icon name="download" size="sm" />{{ m.addToMyCalendar }}</button>
      </div>
    </header>

    <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
      <template #skeleton>
        <div class="cal-wrap">
          <div class="card cal-main"><Skeleton shape="text" width="220px" /><Skeleton shape="block" height="290px" /></div>
          <div class="card cal-up"><Skeleton shape="row" :count="UPCOMING_SHOWN" /></div>
        </div>
      </template>
      <div v-if="!program" class="card" data-test="no-program">
        <EmptyState icon="cap" as="h2" :title="m.noProgram"><RouterLink class="btn primary" data-main-action :to="{ name: 'onboarding' }">{{ m.finishOnboarding }}</RouterLink></EmptyState>
      </div>
      <div v-else class="cal-wrap" :class="{ alone: events.length === 0 }" :data-mode="mode">
        <section class="card cal-main" :aria-label="m.title">
          <div class="cal-bar">
            <div ref="pickWrap" class="cal-pick-wrap" @focusout="onPickerFocusOut">
              <button
                ref="pickTrigger"
                class="cal-pick"
                type="button"
                aria-haspopup="listbox"
                :aria-expanded="pickerOpen"
                :aria-controls="pickerOpen ? 'cal-picker' : undefined"
                data-test="range"
                @click="togglePicker"
                @keydown="onTriggerKey"
              >
                <b>{{ rangeLabel }}</b><Icon name="down" />
              </button>
              <Transition name="pop">
                <div v-if="pickerOpen" id="cal-picker" ref="pickerList" class="cal-picker" role="listbox" tabindex="-1" :aria-label="mode === 'week' ? m.pickWeek : m.pickMonth" @keydown="onPickerKey">
                  <button
                    v-for="item in pickerItems"
                    :key="item.key"
                    type="button"
                    role="option"
                    tabindex="-1"
                    :aria-selected="item.selected"
                    :class="{ wide: mode === 'month' }"
                    @click="pick(item.key)"
                  >
                    <b>{{ item.label }}</b><span>{{ item.range }}</span><em v-if="item.now">{{ m.now }}</em>
                  </button>
                </div>
              </Transition>
            </div>
            <p class="cal-subt" data-test="subtitle">{{ subtitle }}</p>
            <p v-if="events.length === 0" class="small t2" data-test="no-dates">{{ m.noDates }} · <RouterLink class="link" :to="{ name: 'guides' }">{{ m.openGuides }}</RouterLink></p>
            <div class="cal-nav">
              <button class="btn sm ghost" type="button" :disabled="atHome" data-test="today" @click="goHome">{{ m.today }}</button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.previous" data-test="prev" @click="go(-1)"><Icon name="left" /></button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.next" data-test="next" @click="go(1)"><Icon name="right" /></button>
            </div>
          </div>

          <div ref="scroller" class="cal-scroll" role="region" tabindex="0" :aria-label="m.grid">
            <div v-if="mode === 'week'" class="cal-week" :style="{ '--lanes': lanesOf(barsOfWeek), '--bars': Math.max(1, barsOfWeek.length) }" data-test="week">
              <div v-for="(day, i) in weekDays" :key="day" class="cal-dh" :class="{ today: day === today }">
                <span aria-hidden="true">{{ m.weekdays[i] }}</span><span class="sr-only">{{ m.spokenWeekdays[i] }}</span><b>{{ dayOfMonth(day) }}</b>
              </div>
              <div v-for="(day, i) in weekDays" :key="`c${day}`" class="cal-cell" :class="{ today: day === today, weekend: isWeekend(day) }" :style="{ '--column': i + 1 }" :data-day="day"></div>
              <button
                v-for="(bar, i) in barsOfWeek"
                :key="bar.event.id"
                type="button"
                class="cal-ev"
                :class="[paintOf(bar), { late: bar.column > MIDDLE_COLUMN }]"
                :style="{ ...placeOf(bar), '--order': i }"
                :data-event-id="bar.event.id"
                :aria-pressed="bar.event.id === selectedId"
                :title="titleOf(bar.event)"
                data-test="event"
                @click="select(bar.event, $event)"
              >
                <span class="copy">
                  <span class="sr-only">{{ m.kinds[bar.event.kind] }}</span>
                  <span class="forced-colours-label" aria-hidden="true">{{ m.kinds[bar.event.kind] }}</span>
                  <Icon :name="EVENT_KIND_ICONS[bar.event.kind]" size="sm" />
                  <b class="event-title">{{ titleOf(bar.event) }}</b>
                </span>
                <span class="stretch" aria-hidden="true"></span>
              </button>
            </div>

            <div v-else class="cal-month" data-test="month">
              <div class="cal-mweek">
                <div v-for="(d, i) in m.weekdays" :key="d" class="cal-mh"><span aria-hidden="true">{{ d }}</span><span class="sr-only">{{ m.spokenWeekdays[i] }}</span></div>
              </div>
              <div v-for="row in monthRows" :key="row.monday" class="cal-mweek days" :style="{ '--lanes': lanesOf(row.bars) }">
                <div v-for="({ day, hidden }, i) in row.days" :key="day" class="cal-md" :class="{ out: !sameMonth(day, month), today: day === today }" :style="{ '--column': i + 1 }" :data-day="day">
                  <button type="button" class="n" :aria-label="m.spokenDay(day)" @click="openWeek(day)">{{ dayOfMonth(day) }}</button>
                  <button v-if="hidden" type="button" class="more" :aria-label="m.moreLabel(hidden, day)" @click="openWeek(day)">{{ m.more(hidden) }}</button>
                </div>
                <button
                  v-for="bar in row.bars"
                  :key="bar.event.id"
                  type="button"
                  class="cal-chip"
                  :class="[paintOf(bar), { narrow: bar.span === 1 }]"
                  :style="placeOf(bar)"
                  :data-event-id="bar.event.id"
                  :aria-pressed="bar.event.id === selectedId"
                  :title="titleOf(bar.event)"
                  data-test="event"
                  @click="select(bar.event, $event)"
                >
                  <span class="sr-only">{{ m.kinds[bar.event.kind] }}</span>
                  <span class="forced-colours-label" aria-hidden="true">{{ m.kinds[bar.event.kind] }}</span>
                  <Icon :name="EVENT_KIND_ICONS[bar.event.kind]" size="sm" /><span class="event-title">{{ titleOf(bar.event) }}</span>
                </button>
              </div>
            </div>
          </div>
          <ul class="cal-key" aria-hidden="true" data-test="key">
            <li v-for="kind in shownKinds" :key="kind" class="icon-label"><span :class="['swatch', EVENT_KIND_PAINTS[kind]]"><Icon :name="EVENT_KIND_ICONS[kind]" size="sm" /></span><span>{{ m.kinds[kind] }}</span></li>
          </ul>
        </section>

        <section v-if="events.length > 0" class="card cal-up" aria-labelledby="cal-upcoming">
          <h2 id="cal-upcoming">{{ m.upcoming }}</h2>
          <p v-if="upcoming.length === 0" class="small t2">{{ m.noUpcoming }}</p>
          <ul v-else class="cal-up-list" data-test="upcoming">
            <li v-for="e in upcoming" :key="e.id">
              <button type="button" class="cal-up-item" data-test="upcoming-item" @click="select(e, $event)">
                <span class="d"><b>{{ dayOfMonth(e.startsOn) }}</b><small>{{ m.monthShort(e.startsOn) }}</small></span>
                <span :class="['swatch', EVENT_KIND_PAINTS[e.kind]]"><Icon :name="EVENT_KIND_ICONS[e.kind]" size="sm" /></span>
                <span class="t">{{ titleOf(e) }}</span>
              </button>
            </li>
          </ul>
        </section>
      </div>
    </LoadSwap>

    <ModalDialog variant="drawer" :open="selected !== null" labelledby="cal-detail-title" :title="selected ? titleOf(selected) : ''" @close="closeDetail">
      <template v-if="selected" #lead><span class="lead"><Icon :name="EVENT_KIND_ICONS[selected.kind]" /><span class="sr-only">{{ m.kinds[selected.kind] }}</span></span></template>
      <template v-if="selected && otherTitle(selected)" #subtitle>{{ otherTitle(selected) }}</template>
      <div v-if="selected" class="cal-detail" data-test="detail">
        <dl class="facts">
          <div class="fact">
            <dt>{{ m.when }}</dt>
            <dd>
              <span aria-hidden="true">{{ spanIn(selected, m.longDay) }}</span><span class="sr-only">{{ spanIn(selected, m.spokenDay) }}</span>
              <small>{{ m.days(daysFromTo(selected.startsOn, selected.endsOn)) }}<template v-if="timeLeft(selected)"> · {{ timeLeft(selected) }}</template></small>
            </dd>
          </div>
          <div class="fact"><dt>{{ m.termLabel }}</dt><dd>{{ termOf(selected) }}</dd></div>
          <div v-if="selected.notes" class="fact"><dt>{{ m.notes }}</dt><dd class="notes">{{ selected.notes }}</dd></div>
          <div v-if="selected.sourceUrl" class="fact"><dt>{{ m.source }}</dt><dd><ExternalLink class="link" :href="selected.sourceUrl">{{ m.sourceLink }}</ExternalLink></dd></div>
          <div class="fact"><dt>{{ m.updated }}</dt><dd>{{ updatedOn(selected) }}</dd></div>
        </dl>
        <div v-if="isStudentAction(selected.kind)" class="acts">
          <RouterLink class="btn primary" :to="{ name: 'plans' }" data-main-action data-test="open-plans"><Icon name="columns" size="sm" />{{ m.openPlans }}</RouterLink>
        </div>
      </div>
    </ModalDialog>
  </div>
</template>

<style scoped>
.cal-wrap { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 16px; align-items: start; }
.cal-wrap.alone { grid-template-columns: minmax(0, 1fr); }
@media print { .cal-wrap { grid-template-columns: minmax(0, 1fr); } }
.cal-main { min-width: 0; display: grid; gap: 14px; }
.cal-bar { display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap; }
.cal-pick-wrap { position: relative; }
.cal-pick { display: inline-flex; align-items: center; gap: 8px; border: 0; background: none; padding: 4px 8px 4px 0; border-radius: var(--r-sm); cursor: pointer; color: var(--ink); }
.cal-pick b { font: 700 var(--fs-2xl)/1.15 var(--display); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.cal-pick .icon { color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.cal-pick[aria-expanded='true'] .icon { transform: rotate(180deg); }
.cal-subt { font-size: var(--fs-md); color: var(--ink-3); }
.cal-picker {
  position: absolute; z-index: 40; top: calc(100% + 6px); left: 0; width: 280px; max-height: 340px; overflow-y: auto; padding: 6px; display: grid; gap: 2px;
  background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg);
}
.cal-picker button { display: grid; grid-template-columns: 76px 1fr auto; gap: 8px; align-items: center; padding: 8px 10px; border: 0; border-radius: var(--r-sm); background: none; text-align: left; cursor: pointer; font: 500 var(--fs-md) var(--font); color: var(--ink-2); }
.cal-picker button.wide { grid-template-columns: 1fr 0 auto; }
.cal-picker button[aria-selected='true'] { background: var(--surface-3); color: var(--ink); }
.cal-picker b { font-weight: 600; color: var(--ink); }
.cal-picker span { font-variant-numeric: tabular-nums; }
.cal-picker em { font-style: normal; font-size: var(--fs-xs); font-weight: 600; padding: 1px 7px; border-radius: var(--r-pill); background: var(--acc-bg); color: var(--acc-ink); }
.cal-nav { margin-left: auto; display: flex; align-items: center; gap: 4px; }
.cal-scroll { position: relative; margin: -4px; padding: 4px; overflow-x: auto; container-type: inline-size; }

.cal-week {
  --week-gap: 6px;
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); grid-template-rows: auto repeat(var(--lanes), auto) minmax(12px, 1fr); gap: 4px var(--week-gap);
}
.cal-dh { display: flex; align-items: center; gap: 8px; padding: 4px 4px 6px; font-size: var(--fs-md); color: var(--ink-2); }
.cal-dh b { font: 600 var(--fs-xl) var(--display); color: var(--ink); width: 1.7em; height: 1.7em; display: grid; place-items: center; margin-left: -4px; border-radius: var(--r-pill); font-variant-numeric: tabular-nums; }
.cal-dh.today b { background: var(--acc-bg); color: var(--acc-ink); }
.cal-cell { grid-column: var(--column); grid-row: 2 / -1; min-height: 200px; border-radius: var(--r-sm); background: var(--surface-2); }
.cal-cell.weekend { background: color-mix(in oklab, var(--surface-2) 55%, var(--surface)); }
.cal-cell.today { background: var(--surface-3); }

.plain, .action, .exam, .off { --paint: var(--surface); --paint-edge: var(--edge-strong); --paint-ink: var(--ink); --paint-icon: var(--ink-3); }
.action { --paint: color-mix(in oklab, var(--info) 20%, var(--surface)); --paint-edge: color-mix(in oklab, var(--info) 60%, var(--surface)); --paint-icon: var(--info); }
.exam { --paint: var(--ink); --paint-edge: var(--ink); --paint-ink: var(--on-ink); --paint-icon: var(--on-ink); }
.off { --paint-hatch: repeating-linear-gradient(135deg, var(--surface-3) 0 4px, transparent 4px 10px); }
.cal-ev, .cal-ev .stretch, .cal-chip, .swatch { background: var(--paint-hatch, none) var(--paint); border: 1px solid var(--paint-edge); border-radius: var(--r-xs); color: var(--paint-ink); }
:is(.cal-ev, .cal-chip, .swatch) .icon { color: var(--paint-icon); }
.swatch { flex: none; display: grid; place-items: center; width: 24px; height: 24px; }

.cal-ev, .cal-chip { cursor: pointer; font: inherit; text-align: left; transition: border-color var(--dur-small) var(--ease-out); }
.cal-ev { grid-column: var(--column) / span var(--span); grid-row: calc(var(--lane) + 2); margin: 4px 4px 0; min-width: 0; padding: 8px 6px; }
.cal-ev .stretch { display: none; }
.cal-ev .copy { display: block; font-size: var(--fs-md); line-height: var(--label-line); }
.cal-ev .icon { float: left; height: 1lh; margin-right: 6px; }
.cal-ev b { display: block; font-weight: 600; overflow-wrap: anywhere; }
:is(.cal-ev, .cal-chip).on { outline: 2px solid var(--info); outline-offset: 1px; }
:is(.cal-ev, .cal-chip).cont { margin-left: 0; }
:is(.cal-ev, .cal-chip).runs-on { margin-right: 0; }

@container (max-width: 870px) {
  .cal-week { grid-template-rows: auto repeat(var(--bars), auto) minmax(12px, 1fr); }
  .cal-dh { flex-direction: column; gap: 2px; padding-inline: 0; }
  .cal-dh b { margin-left: 0; }
  .cal-cell:not(.today) { background: none; }
  .cal-ev, .cal-ev:is(.cont, .runs-on) {
    --day: calc((100cqi + var(--week-gap)) / 7); --days: calc(var(--day) * var(--span) - var(--week-gap));
    grid-column: 1 / -1; grid-row: calc(var(--order) + 2); justify-self: start; width: fit-content; min-width: var(--days);
    margin: 0 0 0 calc(var(--day) * (var(--column) - 1)); padding: 8px 0; border-color: transparent; border-inline-width: 0; background: none; color: var(--ink);
  }
  .cal-ev.late, .cal-ev.late:is(.cont, .runs-on) { justify-self: end; margin: 0 calc(100cqi + var(--week-gap) - var(--day) * (var(--column) + var(--span) - 1)) 0 0; }
  .cal-ev .icon { color: var(--ink-2); }
  .cal-ev .copy { display: flex; }
  .cal-ev.late .copy { width: fit-content; margin-left: auto; }
  .cal-ev .stretch { display: block; width: var(--days); height: 12px; margin-top: 6px; }
  .cal-ev.late .stretch { margin-left: auto; }
}

.cal-month { display: grid; gap: 6px; min-width: 480px; }
.cal-mweek { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px 6px; }
.cal-mweek.days { grid-template-rows: 2.25rem repeat(var(--lanes), auto) minmax(24px, 1fr); }
.cal-mh { font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); padding: 2px 6px 4px; }
.cal-md { grid-column: var(--column); grid-row: 1 / -1; min-height: 96px; border-radius: var(--r-sm); background: var(--surface-2); padding: 4px; display: flex; flex-direction: column; align-items: flex-start; justify-content: space-between; min-width: 0; }
.cal-md.out { background: color-mix(in oklab, var(--surface-2) 55%, var(--surface)); }
.cal-md .n { width: 2em; height: 2em; border: 0; border-radius: var(--r-pill); background: none; font: 600 var(--fs-md) var(--display); color: var(--ink); cursor: pointer; font-variant-numeric: tabular-nums; }
.cal-md.out .n { color: var(--ink-3); }
.cal-md.today .n { background: var(--acc-bg); color: var(--acc-ink); }
.cal-chip {
  position: relative; grid-column: var(--column) / span var(--span); grid-row: calc(var(--lane) + 2); margin-inline: 4px;
  display: flex; align-items: center; gap: 4px; min-width: 24px; min-height: 24px; padding: 2px 6px; font: 600 var(--fs-xs)/var(--label-line) var(--font);
}
.cal-chip .icon { flex: none; }
.cal-chip .event-title { min-width: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.cal-md .more { min-height: 20px; border: 0; background: none; font-size: var(--fs-xs); color: var(--ink-2); padding: 0 6px; cursor: pointer; }

.cal-key { list-style: none; margin: 0; padding: 0; min-height: 24px; display: flex; flex-wrap: wrap; gap: 8px 16px; font-size: var(--fs-sm); color: var(--ink-2); }

.alone .cal-key { display: none; }

.cal-up { display: grid; gap: 8px; }
.cal-up-list { list-style: none; margin: 0 -8px; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap: 0 16px; }
.cal-up-list li { display: grid; min-width: 0; }
.cal-up-item {
  display: grid; grid-template-columns: 40px auto minmax(0, 1fr); gap: 12px; align-items: center; min-height: 60px; padding: 8px; border: 0; border-radius: var(--r-sm); background: none;
  text-align: left; cursor: pointer; font: inherit; color: inherit; transition: background-color var(--dur-small) var(--ease-out);
}
.cal-up-item .d { display: grid; justify-items: center; line-height: 1; gap: 4px; }
.cal-up-item .d b { font: 700 var(--fs-xl) var(--display); font-variant-numeric: tabular-nums; }
.cal-up-item .d small { font-size: var(--fs-xs); color: var(--ink-3); }
.cal-up-item .t { font-size: var(--fs-md); font-weight: 600; line-height: var(--label-line); overflow-wrap: anywhere; }

.lead { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--r-sm); background: var(--surface-3); color: var(--ink-2); }
.cal-detail { display: grid; gap: 22px; }
.facts { display: grid; gap: 16px; margin: 0; }
.fact { display: grid; grid-template-columns: 100px minmax(0, 1fr); gap: 16px; font-size: var(--fs-md); }
.fact dt { color: var(--ink-3); }
.fact dd { margin: 0; overflow-wrap: anywhere; }
.fact dd.notes { white-space: pre-line; }
.fact small { display: block; margin-top: 4px; font-size: var(--fs-sm); color: var(--ink-3); }

@media (hover: hover) {
  .cal-pick:hover .icon { color: var(--ink); }
  .cal-picker button:hover { background: var(--surface-2); color: var(--ink); }
  .cal-ev:hover, .cal-chip:hover { border-color: var(--ink-3); }
  .cal-up-item:hover { background: var(--surface-2); }
  .cal-md .n:hover { background: var(--surface-3); }
}

@media (forced-colors: active), print {
  .cal-chip .event-title { display: block; overflow: visible; }
  .cal-chip, .cal-ev .copy { display: grid; grid-template-columns: auto minmax(0, 1fr); row-gap: 2px; overflow-wrap: anywhere; }
  :is(.cal-chip, .cal-ev) .forced-colours-label { grid-column: 1 / -1; }
}
@media (forced-colors: active) {
  :is(.cal-chip, .cal-ev).on .icon { color: HighlightText; }
}

@media (max-width: 1560px) {
  .cal-wrap { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 620px) { .cal-pick-wrap { flex-basis: 100%; } }
@media (max-width: 620px) and (forced-colors: none) {
  .cal-month { min-width: 0; gap: 4px; }
  .cal-mweek { column-gap: 4px; }
  .cal-md { min-height: 64px; padding: 4px 0; align-items: center; }
  .cal-mh { padding-inline: 0; text-align: center; }
  .cal-chip { margin-inline: 2px; }
  .cal-chip .event-title { display: block; white-space: nowrap; text-overflow: ellipsis; }
  .cal-chip.narrow { justify-content: center; padding: 0; }
  .cal-chip.narrow .event-title { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
}
</style>
