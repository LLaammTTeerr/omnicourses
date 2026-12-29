<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { SHELL_MESSAGES } from '../shell/messages.js';

defineProps<{ text: string }>();
defineEmits<{ retry: [] }>();
const shell = useMessages(SHELL_MESSAGES);
</script>

<template>
  <div class="callout bad load-failed" role="alert">
    <Icon name="alert" />
    <span class="load-failed-text">{{ text }}</span>
    <button class="btn action" type="button" @click="$emit('retry')"><Icon name="refresh" size="sm" />{{ shell.retry }}</button>
  </div>
</template>

<style scoped>
.load-failed { align-items: center; flex-wrap: wrap; }
.card.flush > .load-failed, .card.flush > .load-swap > .load-failed { margin: 8px var(--inset) 22px; }
.load-failed > .icon { margin-top: 0; color: var(--bad); }
.load-failed-text { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
@media (max-width: 620px) {
  .card.flush > .load-failed, .card.flush > .load-swap > .load-failed { margin-bottom: 16px; }
}
</style>
