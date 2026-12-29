<script setup lang="ts">
import ModalDialog from '../components/ModalDialog.vue';
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import ProblemNote from './ProblemNote.vue';

withDefaults(defineProps<{ open: boolean; title: string; body: string; confirm: string | null; icon?: IconName; busy: boolean; problem: ProblemView | null }>(), { icon: 'trash' });
const emit = defineEmits<{ close: []; confirm: []; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
</script>

<template>
  <ModalDialog :open="open" role="alertdialog" :title="title" labelledby="admin-confirm-title" describedby="admin-confirm-body" :busy="busy" data-test="confirm-dialog" @close="emit('close')">
    <p id="admin-confirm-body" class="t2">{{ body }}</p>
    <ProblemNote :problem="problem" @reload="emit('reload')" />
    <div class="acts">
      <button class="btn" type="button" autofocus v-busy="busy" data-test="confirm-no" @click="emit('close')">{{ confirm === null ? m.close : m.cancel }}</button>
      <button v-if="confirm !== null" class="btn danger" type="button" :disabled="problem?.reload" v-busy="busy" data-test="confirm-yes" @click="emit('confirm')"><Icon :name="busy ? 'refresh' : icon" size="sm" :class="{ spin: busy }" />{{ confirm }}</button>
    </div>
  </ModalDialog>
</template>
