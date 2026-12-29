<script setup lang="ts">
import { focusDialogOpener } from '../focus.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { HELP_MESSAGES } from './messages.js';
import { HELP_KEY, useHelp } from './store.js';

defineProps<{ compact?: boolean }>();
const help = useHelp();
const m = useMessages(HELP_MESSAGES);

function open(event: MouseEvent): void {
  focusDialogOpener(event);
  help.show();
}
</script>

<template>
  <button type="button" class="side-toggle" aria-haspopup="dialog" :aria-keyshortcuts="HELP_KEY" :title="compact ? `${m.open} (${HELP_KEY})` : undefined" data-test="help-open" @click="open">
    <span class="ico"><Icon name="help" /></span>
    <span class="tx">{{ m.open }}</span>
    <kbd class="tx key-hint" aria-hidden="true">{{ HELP_KEY }}</kbd>
  </button>
</template>

<style scoped>
.key-hint { margin-left: auto; font-family: var(--font); font-size: var(--fs-xs); line-height: var(--label-line); color: var(--ink-3); }
</style>
