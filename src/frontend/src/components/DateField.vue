<script setup lang="ts">
import { computed, nextTick, ref, useAttrs, useId, watch } from 'vue';
import { formatDate, LANGUAGES, useLocale, useMessages, type Lang } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { vietnamDate } from '../terms.js';
import { addDays, addMonths, clampDay, DAYS_IN_WEEK, mondayOf, monthOf, parseDay, utc, weekdayIndex, weeksOf } from './calendar-day.js';
import { COMPONENT_MESSAGES } from './messages.js';
import { usePopover } from './popover.js';

defineOptions({ inheritAttrs: false });

const CALENDAR_SIZE = { heightPx: 360, minWidthPx: 304 };
const MONTHS_IN_YEAR = 12;
const ANY_MONDAY = '2024-01-01';
const WEEKDAY_STYLE: Record<Lang, 'narrow' | 'short'> = { vi: 'narrow', en: 'short' };

const props = defineProps<{ id?: string; min?: string | undefined; max?: string | undefined; disabled?: boolean }>();
const value = defineModel<string>({ required: true });
const locale = useLocale();
const m = useMessages(COMPONENT_MESSAGES);

const attrs = useAttrs();
const inputAttrs = computed(() => {
  const { class: _class, style: _style, 'aria-invalid': _invalid, ...rest } = attrs;
  return rest;
});
const ownId = useId();
const inputId = computed(() => props.id ?? ownId);
const monthTitleId = `${ownId}-month`;

const root = ref<HTMLElement | null>(null);
const opener = ref<HTMLButtonElement | null>(null);
const grid = ref<HTMLElement | null>(null);
const usedKeyboard = ref(false);
const { open, position, show, hide } = usePopover(root, CALENDAR_SIZE);

const allowed = (day: string) => clampDay(day, props.min, props.max) === day;
const written = (day: string) => (parseDay(day) === day ? formatDate(day, locale.lang) : day);

const text = ref(written(value.value));
const typing = ref(false);
const unreadable = ref(false);
const invalid = computed(() => unreadable.value || attrs['aria-invalid'] === true || attrs['aria-invalid'] === 'true');
const readDay = (typed: string) => {
  const day = parseDay(typed);
  return day && allowed(day) ? day : null;
};

watch([value, () => locale.lang], () => {
  if (typing.value || unreadable.value) return;
  text.value = written(value.value);
});

function type(event: Event): void {
  typing.value = true;
  text.value = (event.target as HTMLInputElement).value;
  const day = readDay(text.value);
  if (day || !text.value.trim()) {
    unreadable.value = false;
    value.value = day ?? '';
  }
}
function finishTyping(): void {
  if (!typing.value) return;
  typing.value = false;
  const day = readDay(text.value);
  unreadable.value = !day && text.value.trim() !== '';
  value.value = day ?? '';
  if (!unreadable.value) text.value = written(value.value);
}

const today = computed(() => vietnamDate(new Date()));
const focusedDay = ref(today.value);
const month = computed(() => monthOf(focusedDay.value));
const weeks = computed(() => weeksOf(month.value));
const canGo = (months: number) => {
  const next = monthOf(addMonths(focusedDay.value, months));
  return (!props.min || next >= monthOf(props.min)) && (!props.max || next <= monthOf(props.max));
};
const inLanguage = (day: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LANGUAGES[locale.lang].tag, { timeZone: 'UTC', ...options }).format(utc(day));
const monthTitle = computed(() => {
  const name = inLanguage(focusedDay.value, { month: 'long', year: 'numeric' });
  return name.charAt(0).toUpperCase() + name.slice(1);
});
const weekdays = computed(() =>
  Array.from({ length: DAYS_IN_WEEK }, (_, i) => addDays(ANY_MONDAY, i)).map((day) => ({
    short: inLanguage(day, { weekday: WEEKDAY_STYLE[locale.lang] }),
    full: inLanguage(day, { weekday: 'long' }),
  })),
);
const spokenDay = (day: string) => inLanguage(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

async function focusDay(): Promise<void> {
  await nextTick();
  grid.value?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
}
function openCalendar(byKeyboard: boolean): void {
  if (props.disabled) return;
  finishTyping();
  usedKeyboard.value = byKeyboard;
  focusedDay.value = clampDay(value.value || today.value, props.min, props.max);
  show();
  void focusDay();
}
function closeCalendar(byKeyboard: boolean): void {
  usedKeyboard.value = byKeyboard;
  hide();
  opener.value?.focus({ preventScroll: true });
}
function toggle(event: MouseEvent): void {
  const byKeyboard = event.detail === 0;
  if (open.value) closeCalendar(byKeyboard);
  else openCalendar(byKeyboard);
}
function pick(day: string, event: MouseEvent): void {
  unreadable.value = false;
  value.value = day;
  text.value = written(day);
  closeCalendar(event.detail === 0);
}
function goToMonth(months: number): void {
  if (canGo(months)) focusedDay.value = clampDay(addMonths(focusedDay.value, months), props.min, props.max);
}

const dayAfterKey = (event: KeyboardEvent): string | null => {
  const day = focusedDay.value;
  const monthStep = event.shiftKey ? MONTHS_IN_YEAR : 1;
  switch (event.key) {
    case 'ArrowLeft': return addDays(day, -1);
    case 'ArrowRight': return addDays(day, 1);
    case 'ArrowUp': return addDays(day, -DAYS_IN_WEEK);
    case 'ArrowDown': return addDays(day, DAYS_IN_WEEK);
    case 'Home': return mondayOf(day);
    case 'End': return addDays(day, DAYS_IN_WEEK - 1 - weekdayIndex(day));
    case 'PageUp': return addMonths(day, -monthStep);
    case 'PageDown': return addMonths(day, monthStep);
    default: return null;
  }
};
function moveInGrid(event: KeyboardEvent): void {
  const next = dayAfterKey(event);
  if (!next) return;
  event.preventDefault();
  focusedDay.value = clampDay(next, props.min, props.max);
  void focusDay();
}
function closeOnEscape(event: KeyboardEvent): void {
  if (!open.value) return;
  event.preventDefault();
  event.stopPropagation();
  closeCalendar(true);
}
function closeWhenFocusLeaves(event: FocusEvent): void {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) hide();
}
</script>

<template>
  <div ref="root" class="date-field" :class="attrs.class" :style="attrs.style as never" @keydown.esc="closeOnEscape" @focusout="closeWhenFocusLeaves">
    <input
      :id="inputId"
      class="input"
      type="text"
      autocomplete="off"
      spellcheck="false"
      v-bind="inputAttrs"
      :value="text"
      :disabled="disabled"
      :aria-invalid="invalid || undefined"
      @input="type"
      @blur="finishTyping"
      @keydown.enter="finishTyping"
      @keydown.down.prevent="openCalendar(true)"
    />
    <button ref="opener" class="date-open" type="button" :aria-label="m.openCalendar" aria-haspopup="dialog" :aria-expanded="open" :disabled="disabled" @click="toggle">
      <Icon name="calendar" size="sm" />
    </button>
    <Transition name="pop" :css="!usedKeyboard">
      <div v-if="open" class="date-pop" role="dialog" :aria-label="m.chooseDate" :style="position">
        <div class="date-head">
          <button class="btn ghost sm icon-only" type="button" :aria-label="m.previousMonth" :disabled="!canGo(-1)" @click="goToMonth(-1)"><Icon name="chev" size="sm" class="back" /></button>
          <span :id="monthTitleId" class="date-month" aria-live="polite">{{ monthTitle }}</span>
          <button class="btn ghost sm icon-only" type="button" :aria-label="m.nextMonth" :disabled="!canGo(1)" @click="goToMonth(1)"><Icon name="chev" size="sm" /></button>
        </div>
        <div ref="grid" class="date-grid" role="grid" :aria-labelledby="monthTitleId" @keydown="moveInGrid">
          <div role="row" class="date-week">
            <span v-for="weekday in weekdays" :key="weekday.full" role="columnheader" class="date-weekday" :aria-label="weekday.full">{{ weekday.short }}</span>
          </div>
          <div v-for="(week, w) in weeks" :key="w" role="row" class="date-week">
            <span v-for="(day, d) in week" :key="d" role="gridcell" :aria-selected="day ? day === value : undefined">
              <button
                v-if="day"
                type="button"
                class="date-day"
                :class="{ today: day === today, chosen: day === value }"
                :aria-label="spokenDay(day)"
                :aria-current="day === today ? 'date' : undefined"
                :tabindex="day === focusedDay ? 0 : -1"
                :disabled="!allowed(day)"
                :data-day="day"
                @click="pick(day, $event)"
              >
                {{ Number(day.slice(-2)) }}
              </button>
            </span>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.date-field { position: relative; min-width: 0; }
.date-field .input { padding-right: 48px; font-variant-numeric: tabular-nums; }
.date-open {
  position: absolute; inset: 1px 1px 1px auto; width: 44px; display: grid; place-items: center; padding: 0; border: 0; border-radius: var(--r-sm);
  background: none; color: var(--ink-3); cursor: pointer; transition: color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring);
}
.date-open:active:not(:disabled) { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.date-open:disabled { cursor: not-allowed; opacity: 0.55; }
.date-open:focus-visible { outline: 2px solid var(--info); outline-offset: -4px; }
.date-pop {
  position: fixed; z-index: 120; width: 304px; min-width: 0 !important; max-width: calc(100vw - 16px); max-height: var(--room, 100dvh); overflow-y: auto; overscroll-behavior: contain;
  padding: 12px; background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg);
}
@media screen { :root[data-theme='dark'] .date-pop { background: var(--surface-2); border-color: var(--edge-strong); } }
.date-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.date-month { font-size: var(--fs-md); font-weight: 600; font-variant-numeric: tabular-nums; }
.back { transform: rotate(180deg); }
.date-grid { display: grid; align-content: start; min-height: 268px; }
.date-week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); justify-items: center; }
.date-weekday { display: grid; place-items: center; height: 28px; font-size: var(--fs-xs); font-weight: 600; color: var(--ink-3); }
.date-day {
  display: grid; place-items: center; width: 38px; height: 38px; margin: 1px 0; padding: 0; border: 0; border-radius: var(--r-sm); background: none; cursor: pointer;
  font-size: var(--fs-md); font-variant-numeric: tabular-nums; transition: background-color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring);
}
.date-day.today { font-weight: 700; box-shadow: inset 0 0 0 1px var(--edge-strong); }
.date-day.chosen { background: var(--acc-bg); color: var(--acc-ink); font-weight: 600; box-shadow: none; }
.date-day:disabled { color: var(--ink-3); opacity: 0.45; cursor: not-allowed; }
.date-day:active:not(:disabled) { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.date-day:focus-visible { outline: 2px solid var(--info); outline-offset: 1px; }
@media (hover: hover) {
  .date-open:hover:not(:disabled) { color: var(--ink); }
  .date-day:hover:not(:disabled, .chosen) { background: var(--surface-3); transition-duration: var(--dur-press); }
}
@media (forced-colors: active) {
  .date-day.chosen { forced-color-adjust: none; background: Highlight; color: HighlightText; }
  .date-day.today { border: 1px solid CanvasText; }
}
</style>
