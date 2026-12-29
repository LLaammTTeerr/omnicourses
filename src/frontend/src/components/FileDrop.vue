<script setup lang="ts">
import { computed, ref, useAttrs, useId } from 'vue';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { accepts, writeFileSize } from './file-choice.js';
import { COMPONENT_MESSAGES } from './messages.js';
import StatusRegion from './StatusRegion.vue';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ label: string; accept?: string | undefined; id?: string; disabled?: boolean }>();
const file = defineModel<File | null>({ required: true });
const emit = defineEmits<{ reject: [file: File] }>();

const attrs = useAttrs();
const inputAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs;
  return rest;
});
const locale = useLocale();
const m = useMessages(COMPONENT_MESSAGES);
const ownId = useId();
const inputId = computed(() => props.id ?? ownId);
const input = ref<HTMLInputElement | null>(null);
const over = ref(false);

function choose(event: Event): void {
  const field = event.target as HTMLInputElement;
  const chosen = field.files?.[0];
  over.value = false;
  if (!chosen) return;
  if (accepts(props.accept, chosen)) file.value = chosen;
  else emit('reject', chosen);
  field.value = '';
}
function remove(): void {
  file.value = null;
  input.value?.focus();
}
</script>

<template>
  <div class="file-drop" :class="[attrs.class, { over, chosen: file, disabled }]" :style="attrs.style as never">
    <input
      :id="inputId"
      ref="input"
      class="file-input"
      type="file"
      v-bind="inputAttrs"
      :accept="accept"
      :disabled="disabled"
      @change="choose"
      @dragenter="over = true"
      @dragover="over = true"
      @dragleave="over = false"
      @drop="over = false"
    />
    <span class="file-icon"><Icon name="file" /></span>
    <label class="file-label" :class="{ 'sr-only': file }" :for="inputId">{{ label }}</label>
    <StatusRegion class="file-status">
      <template v-if="file"><span class="file-name" :title="file.name">{{ file.name }}</span> <span class="file-size">{{ writeFileSize(file.size, locale.lang) }}</span></template>
    </StatusRegion>
    <button v-if="file" class="btn ghost sm icon-only file-remove" type="button" :aria-label="m.removeFile(file.name)" :disabled="disabled" @click="remove"><Icon name="x" size="sm" /></button>
  </div>
</template>

<style scoped>
.file-drop {
  position: relative; display: flex; align-items: center; justify-content: center; gap: 12px; min-width: 0; min-height: 88px; padding: 16px var(--inset); border-radius: var(--r);
  border: 1.5px dashed var(--field-edge); background: var(--surface); color: var(--ink-2); font-size: var(--fs-md);
  transition: border-color var(--dur-small) var(--ease-out), background-color var(--dur-small) var(--ease-out);
}
.file-drop.chosen { justify-content: flex-start; border-style: solid; border-color: var(--edge-strong); color: var(--ink); }
.file-drop.over { border-color: var(--acc); background: color-mix(in oklab, var(--acc) 8%, var(--surface)); }
.file-drop.disabled { opacity: 0.55; }
.file-drop:has(.file-input:focus-visible) { outline: 2px solid var(--info); outline-offset: 2px; }
.file-drop:has(.file-input[aria-invalid='true']) { border-color: var(--bad); }
.file-input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.file-input:disabled { cursor: not-allowed; }
.file-icon { color: var(--ink-3); }
.file-label { font-weight: 600; }
.file-status { min-width: 0; }
.file-drop.chosen .file-status { flex: 1; display: flex; align-items: baseline; gap: 8px; }
.file-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.file-size { flex: none; font-size: var(--fs-sm); color: var(--ink-3); font-variant-numeric: tabular-nums; }
.file-remove { position: relative; flex: none; }
@media (hover: hover) {
  .file-drop:not(.disabled):hover { border-color: var(--acc); }
}
</style>
