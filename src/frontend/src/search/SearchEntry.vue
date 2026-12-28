<script setup lang="ts">
import { focusDialogOpener } from '../focus.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { SEARCH_MESSAGES } from './messages.js';
import { SEARCH_ARIA_SHORTCUTS, searchKeyHint } from './shortcut.js';
import { useSearch } from './store.js';

defineProps<{ mobile?: boolean; compact?: boolean }>();
const search = useSearch();
const m = useMessages(SEARCH_MESSAGES);
const keyHint = searchKeyHint();

function open(event: MouseEvent): void {
  focusDialogOpener(event);
  search.show();
}
</script>

<template>
  <button v-if="mobile" type="button" class="btn sm ghost icon-only" aria-haspopup="dialog" :aria-label="m.title" data-test="search-phone" @click="open">
    <Icon name="search" size="sm" />
  </button>
  <button v-else type="button" class="side-toggle" aria-haspopup="dialog" :aria-keyshortcuts="SEARCH_ARIA_SHORTCUTS" :title="compact ? `${m.title} (${keyHint})` : undefined" data-test="search" @click="open">
    <span class="ico"><Icon name="search" /></span>
    <span class="tx">{{ m.title }}</span>
    <kbd class="tx key-hint" aria-hidden="true">{{ keyHint }}</kbd>
  </button>
</template>

<style scoped>
.key-hint { margin-left: auto; font-family: var(--font); font-size: var(--fs-xs); line-height: var(--label-line); color: var(--ink-3); }
</style>
