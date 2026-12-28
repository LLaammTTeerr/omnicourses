<script setup lang="ts">
import ModalDialog from '../components/ModalDialog.vue';
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import FormFooter from './FormFooter.vue';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import SaveButton from './SaveButton.vue';

defineProps<{ name: string; open: boolean; title: string; save?: string; blocked?: boolean; dirty?: boolean; busy: boolean; problem: ProblemView | null }>();
const emit = defineEmits<{ close: []; submit: []; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
</script>

<template>
  <ModalDialog :open="open" :title="title" :labelledby="`${name}-title`" variant="drawer" :busy="busy" :busy-text="m.saving" :dirty="dirty" @close="emit('close')">
    <form class="admin-form" novalidate @submit.prevent="emit('submit')">
      <slot />
      <FormFooter :problem="problem" @reload="emit('reload')">
        <button class="btn" type="button" v-busy="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <SaveButton type="submit" :busy="busy" :disabled="blocked || problem?.reload" :label="save ?? m.save" data-main-action data-test="dialog-save" />
      </FormFooter>
    </form>
  </ModalDialog>
</template>
