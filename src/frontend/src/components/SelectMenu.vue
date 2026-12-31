<script setup lang="ts" generic="T extends string | number, O extends { value: T; label: string; short?: string; disabled?: boolean } = { value: T; label: string; short?: string; disabled?: boolean }">
import { computed, nextTick, ref, useAttrs, useId } from 'vue';
import Icon from '../shell/Icon.vue';
import { usePopover } from './popover.js';

defineOptions({ inheritAttrs: false });

const ROOM_TO_OPEN_DOWN_PX = 220;
const LIST_WIDTH_RESERVED_PX = 180;
const TYPE_AHEAD_RESET_MS = 700;
const PAGE_JUMP_OPTIONS = 10;

const props = defineProps<{
  modelValue: T | null | undefined;
  options: readonly O[];
  placeholder?: string;
  id?: string;
  ariaDescribedby?: string;
  disabled?: boolean;
  size?: 'sm';
  listWidthPx?: number | undefined;
}>();
defineSlots<{ value?(props: { option: O | undefined }): unknown; option?(props: { option: O }): unknown }>();
const emit = defineEmits<{ 'update:modelValue': [value: T] }>();
const attrs = useAttrs();
const rootAttrs = computed(() => ({ class: attrs.class, style: attrs.style }));
const buttonAttrs = computed(() => {
  const { class: _c, style: _s, ...rest } = attrs;
  return rest;
});

const uid = useId();
const listId = `${uid}-list`;
const optionId = (i: number) => `${uid}-opt-${i}`;

const active = ref(-1);
const usedKeyboard = ref(false);
const trigger = ref<HTMLButtonElement | null>(null);
const list = ref<HTMLUListElement | null>(null);
const root = ref<HTMLElement | null>(null);
const { open, position, show: showList, hide } = usePopover(root, { heightPx: ROOM_TO_OPEN_DOWN_PX, minWidthPx: props.listWidthPx ?? LIST_WIDTH_RESERVED_PX });

const chosen = computed(() => props.options.findIndex((o) => o.value === props.modelValue));
const shown = computed(() => props.options[chosen.value]?.short ?? props.options[chosen.value]?.label ?? props.placeholder ?? '');

const enabled = (i: number) => i >= 0 && i < props.options.length && !props.options[i]!.disabled;
function step(from: number, by: 1 | -1): number {
  for (let i = from + by; i >= 0 && i < props.options.length; i += by) if (enabled(i)) return i;
  return from;
}
const first = () => step(-1, 1);
const last = () => step(props.options.length, -1);

function show(at = enabled(chosen.value) ? chosen.value : first()): void {
  if (props.disabled) return;
  showList();
  active.value = at;
  void reveal();
}
function pick(i: number): void {
  if (!enabled(i)) return;
  hide();
  if (props.options[i]!.value !== props.modelValue) emit('update:modelValue', props.options[i]!.value);
  trigger.value?.focus();
}

async function reveal(): Promise<void> {
  await nextTick();
  const el = list.value?.querySelector<HTMLElement>(`#${CSS.escape(optionId(active.value))}`);
  if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
}

const COMBINING_MARKS = /\p{M}/gu;
const unaccented = (text: string) => text.normalize('NFD').replace(COMBINING_MARKS, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').toLowerCase();

let typed = '';
let typedAt = 0;
function typeAhead(key: string): void {
  const now = Date.now();
  typed = now - typedAt > TYPE_AHEAD_RESET_MS ? key : typed + key;
  typedAt = now;
  const want = unaccented(typed);
  const order = [...props.options.keys()].map((k) => (k + Math.max(active.value, 0) + (typed.length === 1 ? 1 : 0)) % props.options.length);
  const hit = order.find((i) => enabled(i) && unaccented(props.options[i]!.label).startsWith(want));
  if (hit === undefined) return;
  if (!open.value) show(hit);
  else active.value = hit;
  void reveal();
}

function moveTo(i: number): void {
  active.value = i;
}
function jump(by: 1 | -1): void {
  for (let i = 0; i < PAGE_JUMP_OPTIONS; i++) moveTo(step(active.value, by));
}

type KeyActions = ReadonlyMap<string, () => void>;
const KEYS_WHEN_CLOSED: KeyActions = new Map([
  ['ArrowDown', () => show()],
  ['ArrowUp', () => show()],
  ['Enter', () => show()],
  [' ', () => show()],
  ['Home', () => show(first())],
  ['End', () => show(last())],
]);
const KEYS_WHEN_OPEN: KeyActions = new Map([
  ['ArrowDown', () => moveTo(step(active.value, 1))],
  ['ArrowUp', () => moveTo(step(active.value, -1))],
  ['Home', () => moveTo(first())],
  ['End', () => moveTo(last())],
  ['PageDown', () => jump(1)],
  ['PageUp', () => jump(-1)],
  ['Enter', () => pick(active.value)],
  [' ', () => pick(active.value)],
  ['Escape', hide],
]);
const isCharacter = (event: KeyboardEvent) => event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;

function onKey(event: KeyboardEvent): void {
  if (props.disabled) return;
  usedKeyboard.value = true;
  if (open.value && event.key === 'Tab') return hide();
  const act = (open.value ? KEYS_WHEN_OPEN : KEYS_WHEN_CLOSED).get(event.key);
  if (act) act();
  else if (isCharacter(event)) typeAhead(event.key);
  else return;
  event.preventDefault();
  void reveal();
}

function toggle(event: MouseEvent): void {
  usedKeyboard.value = event.detail === 0;
  if (open.value) hide();
  else show();
}
function pickByPointer(i: number): void {
  usedKeyboard.value = false;
  pick(i);
}
</script>

<template>
  <div ref="root" class="ui-select" :class="[rootAttrs.class, { open }]" :style="rootAttrs.style as never">
    <button
      :id="id"
      ref="trigger"
      :class="['select', 'ui-select-trigger', size]"
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      :aria-expanded="open"
      :aria-controls="listId"
      :aria-describedby="ariaDescribedby"
      :aria-activedescendant="open && active >= 0 ? optionId(active) : undefined"
      :disabled="disabled"
      v-bind="buttonAttrs"
      @click="toggle"
      @keydown="onKey"
      @blur="hide"
    >
      <slot name="value" :option="options[chosen]"><span class="ui-select-fit"><span class="ui-select-value" :class="{ t3: chosen < 0 }">{{ shown }}</span><span v-for="option in options" :key="String(option.value)" class="ui-select-room" aria-hidden="true" :data-room="option.label"></span></span></slot>
      <Icon name="down" size="sm" />
    </button>
    <Transition name="pop" :css="!usedKeyboard">
      <ul
        v-show="open"
        :id="listId"
        ref="list"
        class="ui-select-list"
        role="listbox"
        tabindex="-1"
        :style="position"
        @pointerdown.prevent
        @click.prevent
      >
        <li
          v-for="(option, i) in options"
          :id="optionId(i)"
          :key="String(option.value)"
          role="option"
          :aria-selected="i === chosen"
          :aria-disabled="option.disabled || undefined"
          :class="{ active: i === active }"
          @click="pickByPointer(i)"
          @pointermove="enabled(i) && (active = i)"
        >
          <slot name="option" :option="option"><span>{{ option.label }}</span></slot>
          <Icon v-if="i === chosen" name="check" size="sm" />
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
.ui-select { position: relative; min-width: 0; }
.ui-select-trigger {
  width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; text-align: left; cursor: pointer;
  transition: border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring);
}
@media (hover: hover) {
  .ui-select-trigger:hover:not(:disabled) { border-color: var(--ink-3); }
}
.ui-select-trigger:active:not(:disabled) { transform: scale(var(--press-scale)); transition-duration: var(--dur-press); }
.ui-select-trigger:disabled { opacity: 0.55; cursor: not-allowed; background: var(--surface-2); }
.ui-select-trigger:focus-visible, .ui-select.open .ui-select-trigger { border-color: var(--info); box-shadow: 0 0 0 3px color-mix(in oklab, var(--info) 22%, transparent); }
.ui-select-trigger[aria-invalid='true'], .ui-select.open .ui-select-trigger[aria-invalid='true'] { border-color: var(--bad); }
.ui-select-fit { display: grid; min-width: 0; }
.ui-select-fit > * { grid-area: 1 / 1; }
.ui-select-room::after { content: attr(data-room); }
.ui-select-room { visibility: hidden; height: 0; padding-right: 12px; overflow: hidden; white-space: nowrap; pointer-events: none; }
.ui-select-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ui-select.wrap-value .ui-select-value { overflow: visible; white-space: normal; overflow-wrap: anywhere; }
.ui-select-trigger .icon { color: var(--ink-3); transition: transform var(--dur-small) var(--ease-move); }
.ui-select.open .ui-select-trigger .icon { transform: rotate(180deg); }
.ui-select-list {
  position: fixed; z-index: 120; margin: 0; padding: 4px; list-style: none; max-height: min(300px, 50dvh, var(--room, 100dvh)); overflow-y: auto; overscroll-behavior: contain;
  max-width: min(420px, calc(100vw - 16px)); background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r);
  box-shadow: var(--shadow-lg);
}
.ui-select-list li {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 36px; padding: 8px 12px; border-radius: var(--r-sm);
  font-size: var(--fs-md); line-height: var(--label-line); cursor: pointer; color: var(--ink); white-space: normal; overflow-wrap: anywhere;
}
.ui-select-list li.active { background: var(--surface-2); outline: var(--forced-colours-ring); outline-offset: -2px; }
.ui-select-trigger:focus-visible ~ .ui-select-list li.active { outline: 2px solid var(--info); }
.ui-select-list li[aria-selected='true'] { font-weight: 600; color: color-mix(in oklab, var(--acc) 80%, var(--ink)); }
.ui-select-list li[aria-selected='true'] .icon { color: var(--acc); }
.ui-select-list li[aria-disabled='true'] { color: var(--ink-3); cursor: not-allowed; }
@media screen {
  :root[data-theme='dark'] .ui-select-list { background: var(--surface-2); border-color: var(--edge-strong); }
  :root[data-theme='dark'] .ui-select-list li.active { background: var(--surface-3); }
  :root[data-theme='dark'] .ui-select-list li[aria-selected='true'], :root[data-theme='dark'] .ui-select-list li[aria-selected='true'] .icon { color: var(--info); }
}
</style>
