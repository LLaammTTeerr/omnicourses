<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useMessages } from '../locale.js';
import Icon from './Icon.vue';
import { SHELL_MESSAGES } from './messages.js';

const BACK_KEYS = 'Alt+ArrowLeft';
const FORWARD_KEYS = 'Alt+ArrowRight';

interface HistoryEntry {
  back?: string | null;
  forward?: string | null;
}

const router = useRouter();
const m = useMessages(SHELL_MESSAGES);
const hasBack = ref(false);
const hasForward = ref(false);

function readEntry(): void {
  const entry = window.history.state as HistoryEntry | null;
  hasBack.value = Boolean(entry?.back);
  hasForward.value = Boolean(entry?.forward);
}
readEntry();
onBeforeUnmount(router.afterEach(readEntry));
</script>

<template>
  <div class="history" role="group" :aria-label="m.history">
    <button type="button" class="btn sm ghost icon-only" :disabled="!hasBack" :aria-label="m.back" :title="m.back" :aria-keyshortcuts="BACK_KEYS" data-test="history-back" @click="router.back()">
      <Icon name="left" />
    </button>
    <button type="button" class="btn sm ghost icon-only" :disabled="!hasForward" :aria-label="m.forward" :title="m.forward" :aria-keyshortcuts="FORWARD_KEYS" data-test="history-forward" @click="router.forward()">
      <Icon name="right" />
    </button>
  </div>
</template>

<style scoped>
.history { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
</style>
