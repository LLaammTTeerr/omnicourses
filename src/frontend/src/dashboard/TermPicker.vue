<script lang="ts">
export interface PickerTerm {
  index: number;
  name: string;
  average: string | null;
  credits: string | null;
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { DASHBOARD_MESSAGES } from './messages.js';

const props = defineProps<{ terms: readonly PickerTerm[]; selected: number; label: string }>();
const emit = defineEmits<{ pick: [index: number] }>();
const m = useMessages(DASHBOARD_MESSAGES);

const nowIndex = computed(() => props.terms.length - 1);
const isNow = computed(() => props.selected === nowIndex.value);
const newestFirst = computed(() => [...props.terms].reverse());
const open = ref(false);
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);
const list = ref<HTMLElement | null>(null);
const options = (): HTMLButtonElement[] => [...(root.value?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])];

async function toggle(): Promise<void> {
  open.value = !open.value;
  if (!open.value) return;
  await nextTick();
  options().find((option) => option.getAttribute('aria-selected') === 'true')?.focus();
}

function close(): void {
  open.value = false;
  button.value?.focus();
}

function choose(index: number): void {
  emit('pick', index);
  close();
}

function step(to: number): void {
  if (to < 0 || to > nowIndex.value) return;
  emit('pick', to);
  if (to === 0 || to === nowIndex.value) button.value?.focus();
}

function onListKey(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.stopPropagation();
    close();
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  event.stopPropagation();
  const choices = options();
  const at = choices.indexOf(document.activeElement as HTMLButtonElement);
  choices[Math.max(0, Math.min(choices.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
}

function onKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || open.value) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  step(props.selected + (event.key === 'ArrowLeft' ? -1 : 1));
}

function onListFocusOut({ relatedTarget }: FocusEvent): void {
  if (!(relatedTarget instanceof Node) || list.value?.contains(relatedTarget) || button.value?.contains(relatedTarget)) return;
  open.value = false;
}

function onOutside(event: MouseEvent): void {
  if (open.value && !root.value?.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener('click', onOutside));
onBeforeUnmount(() => document.removeEventListener('click', onOutside));
</script>

<template>
  <div ref="root" :class="['db-scrub', { past: !isNow }]" role="group" :aria-label="m.viewTerm" @keydown="onKey">
    <span class="sr-only" role="status">{{ label }}</span>
    <button type="button" :aria-label="m.previousTerm" :disabled="selected === 0" data-test="previous-term" @click="step(selected - 1)"><Icon name="left" /></button>
    <button ref="button" type="button" class="lb" aria-haspopup="listbox" :aria-expanded="open" aria-controls="db-tpick" data-test="term-label" @click="toggle">{{ label }}</button>
    <div id="db-tpick" ref="list" :class="['db-tpick', { open }]" role="listbox" :aria-label="m.chooseTerm" @keydown="onListKey" @focusout="onListFocusOut">
      <template v-if="open">
        <button v-for="term in newestFirst" :key="term.index" type="button" role="option" :data-pick="term.index" :aria-selected="term.index === selected" @click="choose(term.index)">
          <b>{{ term.name }}</b>
          <span>{{ term.index === nowIndex ? m.current : term.average }}</span>
          <span>{{ term.credits }}</span>
        </button>
      </template>
    </div>
    <button type="button" :aria-label="m.nextTerm" :disabled="isNow" data-test="next-term" @click="step(selected + 1)"><Icon name="right" /></button>
    <button type="button" :aria-label="m.backToNow" :title="m.backToNow" :disabled="isNow" data-test="back-to-now" @click="step(nowIndex)"><Icon name="undo" /></button>
  </div>
</template>

<style scoped>
.db-scrub { position: relative; display: flex; align-items: center; gap: 4px; padding: 4px; border-radius: var(--r-sm); background: var(--surface-2); border: 1px solid var(--edge); }
.db-scrub > button { width: 32px; height: 32px; border: 0; border-radius: var(--r-xs); background: none; color: var(--ink-2); display: grid; place-items: center; cursor: pointer; }
.db-scrub > button:disabled { opacity: 0.5; cursor: not-allowed; }
.db-scrub > .lb { width: 148px; padding: 0 8px; font: 600 var(--fs-md)/1.1 var(--font); font-variant-numeric: tabular-nums; white-space: nowrap; }
.db-scrub > .lb[aria-expanded='true'] { background: var(--surface); box-shadow: var(--shadow-sm); }
@media (hover: hover) { .db-scrub > button:hover:not(:disabled) { background: var(--surface); color: var(--ink); box-shadow: var(--shadow-sm); } }
.past { border-color: color-mix(in oklab, var(--info) 45%, var(--edge)); background: color-mix(in oklab, var(--info) 9%, var(--surface)); }
.past > .lb { color: var(--info); }
.db-tpick {
  position: absolute; z-index: 40; top: calc(100% + 8px); right: 0; width: min(290px, calc(100vw - 32px)); max-height: 380px; overflow-y: auto; padding: 4px; display: none;
  background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg); transform-origin: top right; transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring);
}
.db-tpick.open { display: grid; gap: 4px; }
@starting-style { .db-tpick.open { opacity: 0; transform: scale(0.96); } }
.db-tpick button { display: grid; grid-template-columns: 88px 1fr auto; gap: 8px; align-items: center; justify-items: start; min-height: 40px; padding: 8px 12px; border: 0; background: none; border-radius: var(--r-sm); text-align: left; font: 500 var(--fs-md) var(--font); font-variant-numeric: tabular-nums; color: var(--ink-2); cursor: pointer; }
.db-tpick button:focus-visible { background: var(--surface-2); color: var(--ink); outline: 2px solid var(--info); outline-offset: -2px; }
.db-tpick button[aria-selected='true']:not(:focus-visible) { background: var(--surface-3); color: var(--ink); }
@media (hover: hover) { .db-tpick button:hover { background: var(--surface-2); color: var(--ink); } }
.db-tpick b { font-weight: 600; color: var(--ink); }
@media (max-width: 760px) {
  .db-scrub { width: 100%; }
  .db-scrub > .lb { flex: 1; }
  .db-tpick { left: 0; width: auto; }
}
@media print {
  .db-scrub { border: 0; background: none; }
  .db-scrub > button:not(.lb), .db-tpick.open { display: none; }
}
</style>
