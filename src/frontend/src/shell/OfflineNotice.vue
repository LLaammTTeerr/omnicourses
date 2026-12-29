<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import Icon from './Icon.vue';
import { SHELL_MESSAGES } from './messages.js';

const m = useMessages(SHELL_MESSAGES);
const offline = ref(navigator.onLine === false);
const lose = (): boolean => (offline.value = true);
const regain = (): boolean => (offline.value = false);

onMounted(() => {
  window.addEventListener('offline', lose);
  window.addEventListener('online', regain);
});
onBeforeUnmount(() => {
  window.removeEventListener('offline', lose);
  window.removeEventListener('online', regain);
});
</script>

<template>
  <StatusRegion><Transition name="pop"><p v-if="offline" class="callout warn offline no-print" data-test="offline"><Icon name="offline" />{{ m.offline }}</p></Transition></StatusRegion>
</template>

<style scoped>
.offline { align-items: center; margin-bottom: 16px; font-weight: 600; }
.offline > .icon { margin-top: 0; }
</style>
