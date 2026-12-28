<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { focusOnceRendered, runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import EmptyState from '../components/EmptyState.vue';
import ExternalLink from '../components/ExternalLink.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import { useLocale, useMessages, writeDate } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { academicYearOf, termName, vietnamDate } from '../terms.js';
import { fetchAcademicCalendar, type CalendarEvent } from './api.js';
import {
  academicYearMonths,
  addDays,
  datedTermWeeks,
  DAYS_IN_WEEK,
  dayOfMonth,
  daysFromTo,
  eventsByDay,
  isWeekend,
  monthDays,
  monthStart,
  monthWeeks,
  mondayOf,
  sameMonth,
  sundayOf,
  termWeek,
  thursdayOf,
  weekDays as daysOfWeek,
} from './dates.js';
import { CALENDAR_MESSAGES } from './messages.js';
import { EVENT_KIND_ICONS, eventTitle, isStudentAction, otherEventTitle, spanIn } from './present.js';

const UPCOMING_SHOWN = 4;
const EVENTS_SHOWN_PER_MONTH_DAY = 3;

const locale = useLocale();
const m = useMessages(CALENDAR_MESSAGES);

const { status, data, reload } = useAsyncLoad('the academic calendar', fetchAcademicCalendar);
const events = computed(() => data.value?.events ?? []);
const program = computed(() => data.value?.program ?? null);

const today = ref(vietnamDate(new Date()));
const homeWeek = computed(() => mondayOf(today.value));
const homeMonth = computed(() => monthStart(today.value));
function readToday(): void {
  today.value = vietnamDate(new Date());
}
const mode = ref<'week' | 'month'>('week');
const week = ref(homeWeek.value);
const month = ref(homeMonth.value);
let weekOpenedFromMonth: string | null = null;
const selectedId = ref<string | null>(null);

const weekDays = computed(() => daysOfWeek(week.value));
const days = computed(() => (mode.value === 'week' ? weekDays.value : monthDays(month.value)));
const byDay = computed(() => eventsByDay(events.value, days.value[0]!, days.value.at(-1)!));
const on = (day: string) => byDay.value.get(day) ?? [];
const shownOn = (day: string) => on(day).slice(0, EVENTS_SHOWN_PER_MONTH_DAY);
const hiddenOn = (day: string) => Math.max(0, on(day).length - EVENTS_SHOWN_PER_MONTH_DAY);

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
  return m.value.academicYear(academicYearOf(mode.value === 'week' ? thursdayOf(week.value) : month.value));
});
const atHome = computed(() => (mode.value === 'week' ? week.value === homeWeek.value : month.value === homeMonth.value));

function go(n: number): void {
  if (mode.value === 'week') week.value = addDays(week.value, DAYS_IN_WEEK * n);
  else month.value = monthStart(month.value, n);
  void nextTick(showToday);
}
function goHome(): void {
  week.value = homeWeek.value;
  month.value = homeMonth.value;
  void nextTick(showToday);
}
const weekTouches = (monday: string, first: string) => sameMonth(monday, first) || sameMonth(sundayOf(monday), first);
function showWeekOfMonth(monday: string): void {
  week.value = monday;
  weekOpenedFromMonth = monday;
}
function setMode(next: 'week' | 'month'): void {
  if (next === 'month' && mode.value === 'week' && week.value !== weekOpenedFromMonth) month.value = monthStart(thursdayOf(week.value));
  if (next === 'week' && mode.value === 'month') showWeekOfMonth(weekTouches(homeWeek.value, month.value) ? homeWeek.value : monthWeeks(month.value)[0]!);
  mode.value = next;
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
  mode.value = 'week';
  void focusOnceRendered(pickTrigger);
}

const pickerOpen = ref(false);
const pickWrap = ref<HTMLElement | null>(null);
const pickTrigger = ref<HTMLButtonElement | null>(null);
const pickerList = ref<HTMLElement | null>(null);
const detailCard = ref<HTMLElement | null>(null);
const detailTitle = ref<HTMLHeadingElement | null>(null);
const upcomingList = ref<HTMLElement | null>(null);
let opener: HTMLElement | null = null;
let openedFromUpcoming = false;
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
  if (mode.value !== 'week') return academicYearMonths(academicYearOf(month.value)).map(monthItem);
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
  if (mode.value === 'week') week.value = key;
  else month.value = key;
  closePicker(true);
}

const titleOf = (e: CalendarEvent) => eventTitle(e, locale.lang);
const otherTitle = (e: CalendarEvent) => otherEventTitle(e, locale.lang);
const spanOf = (e: CalendarEvent) => spanIn(e, m.value.day);
const termOf = (e: CalendarEvent) => (e.term === null ? m.value.wholeYear(e.academicYear) : m.value.term(e.term, e.academicYear));
const continues = (e: CalendarEvent, day: string) => day !== e.startsOn && day !== week.value;
const ongoing = (e: CalendarEvent) => e.startsOn <= today.value && e.endsOn >= today.value;
const firstDayShown = (e: CalendarEvent) => (e.startsOn < today.value ? today.value : e.startsOn);

const startsIn = (e: CalendarEvent) => (ongoing(e) ? m.value.ongoing : m.value.startsIn(daysFromTo(today.value, e.startsOn) - 1));

const upcoming = computed(() => events.value.filter((e) => e.endsOn >= today.value).slice(0, UPCOMING_SHOWN));
const selected = computed(() => events.value.find((e) => e.id === selectedId.value) ?? null);

const inShownWeek = (e: CalendarEvent) => e.endsOn >= week.value && e.startsOn <= sundayOf(week.value);
function select(e: CalendarEvent, press: Event): void {
  selectedId.value = selectedId.value === e.id ? null : e.id;
  opener = press.currentTarget instanceof HTMLElement ? press.currentTarget : null;
  openedFromUpcoming = false;
  if (selectedId.value && mode.value === 'week' && !inShownWeek(e)) week.value = mondayOf(e.startsOn);
}

async function revealDetail(): Promise<void> {
  await nextTick();
  const card = detailCard.value;
  if (!card || !scroller.value) return;
  const besideGrid = card.getBoundingClientRect().right <= scroller.value.getBoundingClientRect().left;
  if (besideGrid) return;
  card.scrollIntoView?.({ block: 'nearest' });
  detailTitle.value?.focus({ preventScroll: true });
}

function selectInGrid(e: CalendarEvent, press: Event): void {
  select(e, press);
  void revealDetail();
}

function selectUpcoming(e: CalendarEvent, press: Event): void {
  select(e, press);
  openedFromUpcoming = true;
  void focusOnceRendered(detailTitle);
}

async function closeDetail(): Promise<void> {
  const id = selectedId.value;
  selectedId.value = null;
  await nextTick();
  const returnTo = openedFromUpcoming ? upcomingList.value?.querySelector<HTMLElement>(`[data-event-id="${id}"]`) : opener;
  (returnTo?.isConnected ? returnTo : pickTrigger.value)?.focus();
}

const updatedOn = (e: CalendarEvent) => writeDate(new Date(e.updatedAt), locale.lang);

function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return;
  if (pickerOpen.value) closePicker(true);
  else if (selectedId.value) void closeDetail();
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
      <div v-if="events.length > 0" class="seg" role="group" :aria-label="m.view">
        <button type="button" :aria-pressed="mode === 'week'" data-test="tab-week" @click="setMode('week')">{{ m.week }}</button>
        <button type="button" :aria-pressed="mode === 'month'" data-test="tab-month" @click="setMode('month')">{{ m.month }}</button>
      </div>
    </header>

    <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
      <template #skeleton>
        <div class="cal-wrap">
          <div class="card cal-up"><Skeleton shape="row" :count="UPCOMING_SHOWN" /></div>
          <div class="card cal-main"><Skeleton shape="text" :lines="2" width="220px" /><Skeleton shape="block" height="320px" /></div>
        </div>
      </template>
      <div v-if="!program" class="card" data-test="no-program">
        <EmptyState icon="cap" as="h2" :title="m.noProgram"><RouterLink class="btn" :to="{ name: 'onboarding' }">{{ m.finishOnboarding }}</RouterLink></EmptyState>
      </div>
      <div v-else-if="events.length === 0" class="card" data-test="no-dates">
        <EmptyState icon="calendar" as="h2" :title="m.noDates"><RouterLink class="btn" :to="{ name: 'guides' }">{{ m.openGuides }}</RouterLink></EmptyState>
      </div>
      <div v-else class="cal-wrap" :class="{ 'with-detail': selected }" :data-mode="mode">
        <section class="card cal-up" aria-labelledby="cal-upcoming">
          <h2 id="cal-upcoming">{{ m.upcoming }}</h2>
          <p v-if="upcoming.length === 0" class="small t2">{{ m.noUpcoming }}</p>
          <ul v-else ref="upcomingList" class="cal-up-list" data-test="upcoming">
            <li v-for="e in upcoming" :key="e.id">
              <button type="button" class="cal-up-item press" data-test="upcoming-item" :data-event-id="e.id" @click="selectUpcoming(e, $event)">
                <span class="d"><b>{{ dayOfMonth(firstDayShown(e)) }}</b><small>{{ m.monthShort(firstDayShown(e)) }}</small></span>
                <span class="t">
                  <b>{{ titleOf(e) }}</b>
                  <small><span :class="{ now: ongoing(e) }">{{ startsIn(e) }}</span> · {{ spanOf(e) }}</small>
                </span>
              </button>
            </li>
          </ul>
        </section>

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
              <p class="cal-subt" data-test="subtitle">{{ subtitle }}</p>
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
            <div class="cal-nav">
              <button class="btn sm ghost" type="button" :disabled="atHome" data-test="today" @click="goHome">{{ m.today }}</button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.previous" data-test="prev" @click="go(-1)"><Icon name="left" /></button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.next" data-test="next" @click="go(1)"><Icon name="right" /></button>
            </div>
          </div>

          <div ref="scroller" class="cal-scroll" role="region" tabindex="0" :aria-label="m.grid">
            <div v-if="mode === 'week'" class="cal-week" data-test="week">
              <div v-for="(day, i) in weekDays" :key="day" class="cal-dh" :class="{ today: day === today }">
                <span aria-hidden="true">{{ m.weekdays[i] }}</span><span class="sr-only">{{ m.spokenWeekdays[i] }}</span><b>{{ dayOfMonth(day) }}</b>
              </div>
              <div v-for="day in weekDays" :key="`c${day}`" class="cal-cell" :class="{ today: day === today, weekend: isWeekend(day) }" :data-day="day">
                <button
                  v-for="e in on(day)"
                  :key="e.id"
                  type="button"
                  class="cal-ev"
                  :class="{ action: isStudentAction(e.kind), cont: continues(e, day), on: e.id === selectedId }"
                  :aria-pressed="e.id === selectedId"
                  :title="titleOf(e)"
                  data-test="event"
                  @click="selectInGrid(e, $event)"
                >
                  <template v-if="continues(e, day)">
                    <span class="forced-colours-label">{{ m.kinds[e.kind] }}</span>
                    <i></i><span class="event-title">{{ titleOf(e) }}</span>
                  </template>
                  <template v-else>
                    <span class="code"><i></i><span>{{ m.kinds[e.kind] }}</span></span>
                    <b class="event-title">{{ titleOf(e) }}</b>
                    <span class="room">{{ spanOf(e) }}<template v-if="e.term"> · {{ m.termShort(e.term) }}</template></span>
                  </template>
                </button>
              </div>
            </div>

            <div v-else class="cal-month" data-test="month">
              <div v-for="(d, i) in m.weekdays" :key="d" class="cal-mh"><span aria-hidden="true">{{ d }}</span><span class="sr-only">{{ m.spokenWeekdays[i] }}</span></div>
              <div v-for="day in days" :key="day" class="cal-md" :class="{ out: !sameMonth(day, month), today: day === today }" :data-day="day">
                <button type="button" class="n" :aria-label="m.spokenDay(day)" @click="openWeek(day)">{{ dayOfMonth(day) }}</button>
                <button
                  v-for="e in shownOn(day)"
                  :key="e.id"
                  type="button"
                  class="cal-chip"
                  :class="{ action: isStudentAction(e.kind), on: e.id === selectedId }"
                  :aria-pressed="e.id === selectedId"
                  :title="titleOf(e)"
                  data-test="event"
                  @click="selectInGrid(e, $event)"
                >
                  <span class="forced-colours-label">{{ m.kinds[e.kind] }}</span>
                  <i></i><span class="event-title">{{ titleOf(e) }}</span>
                </button>
                <button v-if="hiddenOn(day)" type="button" class="more" :aria-label="m.moreLabel(hiddenOn(day), day)" @click="openWeek(day)">{{ m.more(hiddenOn(day)) }}</button>
              </div>
            </div>
          </div>
        </section>

        <Transition name="swap">
          <section v-if="selected" ref="detailCard" class="card cal-detail" aria-labelledby="cal-detail-title" data-test="detail">
            <div class="hd">
              <div>
                <p class="kind"><Icon :name="EVENT_KIND_ICONS[selected.kind]" size="sm" />{{ m.kinds[selected.kind] }}</p>
                <h2 id="cal-detail-title" ref="detailTitle" tabindex="-1" data-test="detail-title">{{ titleOf(selected) }}</h2>
                <p v-if="otherTitle(selected)" class="small t3">{{ otherTitle(selected) }}</p>
              </div>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.close" data-test="close" @click="closeDetail"><Icon name="x" /></button>
            </div>
            <div class="facts">
              <div class="fact">
                <span class="fi"><Icon name="calendar" /></span>
                <div>
                  <span class="fl">{{ m.when }}</span>
                  <b><span aria-hidden="true">{{ spanIn(selected, m.longDay) }}</span><span class="sr-only">{{ spanIn(selected, m.spokenDay) }}</span></b>
                  <small>{{ m.days(daysFromTo(selected.startsOn, selected.endsOn)) }}<template v-if="ongoing(selected)"> · {{ m.ongoing }}</template></small>
                </div>
              </div>
              <div class="fact">
                <span class="fi"><Icon name="cap" /></span>
                <div><span class="fl">{{ m.termLabel }}</span><b>{{ termOf(selected) }}</b></div>
              </div>
              <div v-if="selected.notes" class="fact">
                <span class="fi"><Icon name="info" /></span>
                <div><span class="fl">{{ m.notes }}</span><b class="notes">{{ selected.notes }}</b></div>
              </div>
              <div v-if="selected.sourceUrl" class="fact">
                <span class="fi"><Icon name="external" /></span>
                <div><span class="fl">{{ m.source }}</span><b><ExternalLink class="link" :href="selected.sourceUrl">{{ m.sourceLink }}</ExternalLink></b></div>
              </div>
              <div class="fact">
                <span class="fi"><Icon name="clock" /></span>
                <div><span class="fl">{{ m.updated }}</span><b>{{ updatedOn(selected) }}</b></div>
              </div>
            </div>
          </section>
        </Transition>
      </div>
    </LoadSwap>
  </div>
</template>

<style scoped>
.cal-page .page-head { align-items: center; }
.cal-wrap { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 16px; align-items: start; }
.cal-up, .cal-detail { grid-column: 1; grid-row: 1; }
.cal-main { grid-column: 2; grid-row: 1; }
.with-detail .cal-up { visibility: hidden; }
.cal-main { min-width: 0; display: grid; gap: 14px; }
.cal-bar { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.cal-pick-wrap { position: relative; }
.cal-pick { display: inline-flex; align-items: center; gap: 8px; border: 0; background: none; padding: 4px 8px 4px 0; border-radius: var(--r-sm); cursor: pointer; color: var(--ink); }
.cal-pick b { font: 700 var(--fs-2xl)/1.15 var(--display); letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.cal-pick .icon { color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.cal-pick[aria-expanded='true'] .icon { transform: rotate(180deg); }
.cal-subt { font-size: var(--fs-md); color: var(--ink-3); margin-top: 2px; }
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
.cal-nav { display: flex; align-items: center; gap: 4px; }
.cal-scroll { position: relative; overflow-x: auto; }

.cal-week { display: grid; grid-template-columns: repeat(7, minmax(min-content, 1fr)); gap: 6px; min-width: 660px; }
.cal-dh { display: flex; align-items: center; gap: 8px; padding: 4px 4px 6px; font-size: var(--fs-md); color: var(--ink-2); }
.cal-dh b { font: 600 var(--fs-xl) var(--display); color: var(--ink); width: 34px; height: 34px; display: grid; place-items: center; margin-left: -4px; border-radius: var(--r-pill); font-variant-numeric: tabular-nums; }
.cal-dh.today b { background: var(--acc-bg); color: var(--acc-ink); }
.cal-cell { min-height: 240px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface-2); display: grid; align-content: start; gap: 6px; }
.cal-cell.weekend { background: color-mix(in oklab, var(--surface-2) 55%, var(--surface)); }
.cal-cell.today { background: color-mix(in oklab, var(--info) 6%, var(--surface-2)); }
.cal-ev {
  display: grid; gap: 4px; min-width: min-content; padding: 8px; border-radius: var(--r-xs); text-align: left; cursor: pointer; font: inherit; color: var(--ink);
  background: var(--surface); border: 1px solid var(--edge);
  transition: background-color var(--dur-small) var(--ease-out), border-color var(--dur-small) var(--ease-out);
}
.cal-ev.action { background: color-mix(in oklab, var(--acc) 8%, var(--surface)); border-color: color-mix(in oklab, var(--acc) 40%, var(--edge)); }
.cal-ev.on, .cal-chip.on { outline: 2px solid var(--info); outline-offset: -1px; }
.cal-ev .code { display: flex; align-items: center; gap: 6px; padding: 0; background: none; font: 600 var(--fs-xs) var(--font); color: var(--ink-2); }
.cal-ev.action .code { color: var(--info); }
.cal-ev .code i, .cal-ev.cont i { width: 8px; height: 8px; border-radius: var(--r-pill); background: var(--ink-3); flex: none; }
.cal-ev .code span { white-space: normal; }
.cal-ev .code em { margin-left: auto; font: 600 var(--fs-xs) var(--mono); font-style: normal; padding: 1px 6px; border-radius: var(--r-xs); background: color-mix(in oklab, var(--c) 22%, var(--surface)); color: var(--c-ink); white-space: nowrap; }
.cal-ev b { font-size: var(--fs-md); font-weight: 600; line-height: 1.3; }
.cal-ev .room { font-size: var(--fs-xs); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.cal-ev.cont { display: flex; align-items: center; gap: 6px; padding: 4px 8px; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-2); }
.cal-ev.cont span { min-width: 0; }
.cal-ev.action .code i, .cal-ev.action.cont i { background: var(--acc); }

.cal-month { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px; min-width: 480px; }
.cal-mh { font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); padding: 2px 6px 4px; }
.cal-md { min-height: 96px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface-2); padding: 6px; display: grid; align-content: start; gap: 3px; min-width: 0; }
.cal-md.out { background: transparent; }
.cal-md .n { justify-self: start; width: 28px; height: 28px; border: 0; border-radius: var(--r-pill); background: none; font: 600 var(--fs-md) var(--display); color: var(--ink); cursor: pointer; font-variant-numeric: tabular-nums; }
.cal-md.out .n { color: var(--ink-3); }
.cal-md.today .n { background: var(--acc-bg); color: var(--acc-ink); }
.cal-chip {
  position: relative;
  display: flex; align-items: center; gap: 4px; min-width: 24px; min-height: 24px; padding: 2px 6px; border: 1px solid transparent; border-radius: var(--r-xs); text-align: left; cursor: pointer; font: 600 var(--fs-xs) var(--font);
  background: var(--surface-3); color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.cal-chip .event-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.cal-chip.action { background: color-mix(in oklab, var(--acc) 12%, var(--surface)); color: var(--ink); }
.cal-chip i { width: 6px; height: 6px; border-radius: 2px; background: var(--ink-3); flex: none; }
.cal-chip.action i { background: var(--acc); }
.cal-md .more { justify-self: start; border: 0; background: none; font-size: var(--fs-xs); color: var(--ink-3); padding: 0 6px; cursor: pointer; }

.cal-up { display: grid; gap: 12px; }
.cal-up-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 8px; }
.cal-up-list li { display: grid; min-width: 0; }
.cal-up-item { display: grid; grid-template-columns: 44px minmax(0, 1fr); gap: 12px; align-items: center; padding: 10px 12px; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--surface-2); text-align: left; cursor: pointer; font: inherit; color: inherit; }
.cal-up-item .d { display: grid; justify-items: center; line-height: 1; gap: 4px; }
.cal-up-item .d b { font: 700 var(--fs-xl) var(--display); font-variant-numeric: tabular-nums; }
.cal-up-item .d small { font-size: var(--fs-xs); color: var(--ink-3); }
.cal-up-item .t b { display: block; font-size: var(--fs-md); font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.cal-up-item .t small { font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.cal-up-item .now { color: var(--info); font-weight: 600; }

.cal-detail { display: grid; gap: 16px; }
.cal-detail .hd { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; align-items: start; }
.cal-detail .kind { display: flex; align-items: center; gap: 6px; font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); }
.cal-detail h2 { font-size: var(--fs-xl); line-height: 1.25; margin-top: 4px; overflow-wrap: anywhere; }
.cal-detail h2:focus { outline: none; }
.cal-detail .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap: 16px; }
.cal-detail .fact { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 12px; align-items: start; }
.cal-detail .fi { width: 40px; height: 40px; border-radius: var(--r-sm); display: grid; place-items: center; background: var(--surface-3); color: var(--ink-2); }
.cal-detail .fi .icon { width: 18px; height: 18px; }
.cal-detail .fact > div { display: grid; gap: 1px; min-width: 0; padding-top: 1px; }
.cal-detail .fl { font-size: var(--fs-sm); font-weight: 600; color: var(--ink-3); }
.cal-detail .fact b { font-size: var(--fs-body); font-weight: 500; color: var(--ink); line-height: 1.35; overflow-wrap: anywhere; }
.cal-detail .fact b.notes { white-space: pre-line; }
.cal-detail .fact small { font-size: var(--fs-sm); color: var(--ink-3); line-height: 1.4; }

@media (hover: hover) {
  .cal-pick:hover .icon { color: var(--ink); }
  .cal-picker button:hover { background: var(--surface-2); color: var(--ink); }
  .cal-ev:hover, .cal-up-item:hover, .cal-chip:hover { border-color: var(--ink-3); }
  .cal-md .n:hover { background: var(--surface-3); }
}

@media (forced-colors: active) {
  .cal-chip .event-title { overflow: visible; }
  .cal-chip, .cal-ev.cont { display: grid; grid-template-columns: auto minmax(0, 1fr); white-space: normal; overflow-wrap: anywhere; }
  :is(.cal-chip, .cal-ev.cont) .forced-colours-label { grid-column: 1 / -1; }
}

@media (max-width: 1560px) {
  .cal-wrap { grid-template-columns: minmax(0, 1fr); }
  .cal-wrap > * { grid-column: 1; grid-row: auto; }
  .with-detail .cal-up { visibility: visible; }
}
@media (max-width: 620px) and (forced-colors: none) {
  .cal-month { min-width: 0; gap: 4px; }
  .cal-md { min-height: 64px; padding: 4px; justify-items: center; }
  .cal-md .n { justify-self: center; }
  .cal-mh { padding-inline: 0; text-align: center; }
  .cal-chip { justify-content: center; padding: 0; background: none; }
  .cal-chip i { width: 8px; height: 8px; border-radius: var(--r-pill); }
  .cal-chip .event-title { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
</style>
