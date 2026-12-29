<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import { usePopover } from '../components/popover.js';
import { MAX_COMPONENT_NAME } from './score-components.js';

const ROOM_TO_OPEN_DOWN_PX = 220;
const LIST_WIDTH_RESERVED_PX = 160;

const props = defineProps<{ suggestions: readonly string[]; label: string; invalid: boolean; disabled: boolean }>();
const name = defineModel<string>({ required: true });

const uid = useId();
const optionId = (i: number): string => `${uid}-opt-${i}`;
const root = ref<HTMLElement | null>(null);
const active = ref(-1);
const { open, position, show: showList, hide } = usePopover(root, { heightPx: ROOM_TO_OPEN_DOWN_PX, minWidthPx: LIST_WIDTH_RESERVED_PX });

const typed = computed(() => name.value.trim().toLowerCase());
const offered = computed(() => {
  const isWhole = props.suggestions.some((suggestion) => suggestion.toLowerCase() === typed.value);
  return isWhole ? props.suggestions : props.suggestions.filter((suggestion) => suggestion.toLowerCase().includes(typed.value));
});
const listed = computed(() => open.value && offered.value.length > 0);

function show(): void {
  active.value = -1;
  showList();
}
function pick(i: number): void {
  name.value = offered.value[i]!;
  hide();
}
function onKey(event: KeyboardEvent): void {
  const { key } = event;
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    if (!listed.value) show();
    const count = offered.value.length;
    if (count > 0) active.value = key === 'ArrowDown' ? (active.value + 1) % count : (Math.max(active.value, 0) + count - 1) % count;
  } else if (key === 'Enter' && listed.value && active.value >= 0) pick(active.value);
  else if (key === 'Escape' && listed.value) hide();
  else return;
  event.preventDefault();
}
</script>

<template>
  <div ref="root">
    <input
      v-model="name"
      class="input sm"
      role="combobox"
      aria-autocomplete="list"
      autocomplete="off"
      :aria-label="label"
      :aria-expanded="listed"
      :aria-controls="`${uid}-list`"
      :aria-activedescendant="listed && active >= 0 ? optionId(active) : undefined"
      :aria-invalid="invalid || undefined"
      :maxlength="MAX_COMPONENT_NAME"
      :disabled="disabled"
      @click="show"
      @input="show"
      @keydown="onKey"
      @blur="hide"
    />
    <Transition name="pop">
      <ul v-show="listed" :id="`${uid}-list`" class="names" role="listbox" :aria-label="label" :style="position" @pointerdown.prevent>
        <li v-for="(suggestion, i) in offered" :id="optionId(i)" :key="suggestion" role="option" :aria-selected="i === active" :class="{ active: i === active }" @click="pick(i)" @pointermove="active = i">{{ suggestion }}</li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
.names { position: fixed; z-index: 120; margin: 0; padding: 4px; list-style: none; max-height: min(300px, 50dvh, var(--room, 100dvh)); overflow-y: auto; background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg); }
li { min-height: 36px; padding: 8px 12px; border-radius: var(--r-sm); font-size: var(--fs-md); line-height: var(--label-line); cursor: pointer; }
li.active { background: var(--surface-2); outline: var(--forced-colours-ring); outline-offset: -2px; }
@media screen {
  :root[data-theme='dark'] .names { background: var(--surface-2); border-color: var(--edge-strong); }
  :root[data-theme='dark'] li.active { background: var(--surface-3); }
}
</style>
