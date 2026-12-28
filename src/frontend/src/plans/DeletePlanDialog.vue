<script setup lang="ts">
import ModalDialog from '../components/ModalDialog.vue';
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { PLANNER_MESSAGES } from './messages.js';

defineProps<{ open: boolean; name: string; busy: boolean; error: string | null }>();
const emit = defineEmits<{ close: []; confirm: [] }>();
const m = useMessages(PLANNER_MESSAGES);
</script>

<template>
  <ModalDialog :open="open" role="alertdialog" labelledby="delete-plan-title" :title="m.deletePlanTitle" describedby="delete-plan-body" :busy="busy" @close="emit('close')">
    <p id="delete-plan-body" class="body"><b class="plan-quote" :title="name" data-test="delete-name">{{ name }}</b> {{ m.deleteBody }}</p>
    <p v-if="error" class="callout bad" role="alert"><Icon name="alert" size="sm" /><span>{{ error }}</span></p>
    <div class="acts">
      <button class="btn" type="button" autofocus v-busy="busy" @click="emit('close')">{{ m.keep }}</button>
      <button class="btn danger" type="button" data-test="confirm-delete" v-busy="busy" @click="emit('confirm')">{{ m.delete }}</button>
    </div>
  </ModalDialog>
</template>

<style scoped>
.body { margin: 0; color: var(--ink-2); }
.plan-quote {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden;
  margin-bottom: 4px; font-weight: 600; color: var(--ink); overflow-wrap: anywhere;
}
</style>
