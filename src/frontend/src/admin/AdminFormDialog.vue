<script setup lang="ts">
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

defineProps<{ name: string; open: boolean; title: string; lead?: string; busy: boolean; problem: ProblemView | null }>();
const emit = defineEmits<{ close: []; submit: []; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
</script>

<template>
  <ModalDialog :open="open" :labelledby="`${name}-title`" :describedby="lead && `${name}-lead`" :busy="busy" @close="emit('close')">
    <h2 :id="`${name}-title`">{{ title }}</h2>
    <p v-if="lead" :id="`${name}-lead`" class="t2 small">{{ lead }}</p>
    <form class="admin-form" novalidate @submit.prevent="emit('submit')">
      <slot />
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : m.save }}</button>
      </div>
    </form>
  </ModalDialog>
</template>
