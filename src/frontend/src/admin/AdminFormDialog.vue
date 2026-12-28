<script setup lang="ts">
import ModalDialog from '../components/ModalDialog.vue';
import { useMessages } from '../locale.js';
import { ADMIN_MESSAGES } from './messages.js';
import type { ProblemView } from './problem.js';
import ProblemNote from './ProblemNote.vue';

withDefaults(
  defineProps<{ name: string; open: boolean; title: string; lead?: string; save?: string; blocked?: boolean; dirty?: boolean; variant?: 'dialog' | 'drawer'; busy: boolean; problem: ProblemView | null }>(),
  { variant: 'dialog' },
);
const emit = defineEmits<{ close: []; submit: []; reload: [] }>();
const m = useMessages(ADMIN_MESSAGES);
</script>

<template>
  <ModalDialog
    :open="open"
    :title="title"
    :labelledby="`${name}-title`"
    :describedby="lead && `${name}-lead`"
    :variant="variant"
    :busy="busy"
    :busy-text="m.saving"
    :dirty="dirty"
    @close="emit('close')"
  >
    <p v-if="lead" :id="`${name}-lead`" class="t2 small admin-form-lead">{{ lead }}</p>
    <form class="admin-form" :class="{ 'has-footer': variant === 'drawer' }" novalidate @submit.prevent="emit('submit')">
      <slot />
      <ProblemNote :problem="problem" @reload="emit('reload')" />
      <div class="acts">
        <button class="btn" type="button" :disabled="busy" data-test="dialog-cancel" @click="emit('close')">{{ m.cancel }}</button>
        <button class="btn primary" type="submit" :disabled="busy || blocked || problem?.reload" data-test="dialog-save">{{ busy ? m.saving : (save ?? m.save) }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.admin-form-lead { margin-bottom: 12px; }
.has-footer .acts { position: sticky; bottom: 0; z-index: 1; margin-inline: -22px; padding: 12px 22px; border-top: 1px solid var(--line); background: var(--surface); }
.has-footer :deep(:is(input, textarea, button)) { scroll-margin-block: 80px; }
@media (max-width: 620px) { .has-footer .acts { margin-inline: -16px; padding-inline: 16px; } }
</style>
