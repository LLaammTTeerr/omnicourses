<script setup lang="ts">
import { vGlide } from '../components/glide.js';
import { useMessages } from '../locale.js';
import { TRANSCRIPT_MESSAGES } from './messages.js';

defineProps<{ byGroup: boolean }>();
const emit = defineEmits<{ change: [byGroup: boolean] }>();
const m = useMessages(TRANSCRIPT_MESSAGES);
</script>

<template>
  <div v-glide class="seg" role="group" :aria-label="m.order">
    <button type="button" :aria-pressed="!byGroup" data-test="tab-term" @click="emit('change', false)">{{ m.byTerm }}</button>
    <button type="button" :aria-pressed="byGroup" data-test="tab-group" @click="emit('change', true)">{{ m.byGroup }}</button>
  </div>
</template>
