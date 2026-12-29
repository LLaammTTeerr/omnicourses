<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { COMPONENT_MESSAGES } from './messages.js';

defineOptions({ inheritAttrs: false });

const RETURNS_AFTER_MS = 1600;

type Outcome = 'idle' | 'copied' | 'failed';

const props = defineProps<{ text: string; label: string }>();
const emit = defineEmits<{ copied: []; failed: [error: unknown] }>();
const m = useMessages(COMPONENT_MESSAGES);

const outcome = ref<Outcome>('idle');
const faces = computed<Record<Outcome, { icon: IconName; label: string }>>(() => ({
  idle: { icon: 'copy', label: props.label },
  copied: { icon: 'check', label: m.value.copied },
  failed: { icon: 'alert', label: m.value.copyFailed },
}));
const said = computed(() => (outcome.value === 'idle' ? '' : faces.value[outcome.value].label));

let timer: ReturnType<typeof setTimeout> | undefined;
function show(next: Outcome): void {
  clearTimeout(timer);
  outcome.value = next;
  timer = setTimeout(() => (outcome.value = 'idle'), RETURNS_AFTER_MS);
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.text);
    show('copied');
    emit('copied');
  } catch (error) {
    show('failed');
    emit('failed', error);
  }
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <span class="copy">
    <button type="button" :aria-label="label" v-bind="$attrs" class="btn action" @click="copy">
      <span class="copy-faces">
        <span v-for="face in faces" :key="face.icon" class="copy-size" :data-label="face.label" aria-hidden="true"></span>
        <Transition name="swap-blur">
          <span :key="outcome" class="copy-face"><Icon :name="faces[outcome].icon" size="sm" :class="{ drawn: outcome === 'copied' }" />{{ faces[outcome].label }}</span>
        </Transition>
      </span>
    </button>
    <span class="sr-only" role="status">{{ said }}</span>
  </span>
</template>

<style scoped>
.copy { position: relative; display: inline-grid; flex: none; }
.copy-faces { display: grid; align-items: center; justify-items: center; }
.copy-faces > * { grid-area: 1 / 1; }
.copy-face { display: inline-flex; align-items: center; gap: 8px; }
.copy-size { visibility: hidden; padding-left: 24px; }
.copy-size::before { display: block; content: attr(data-label) / ''; }
</style>
