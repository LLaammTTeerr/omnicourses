<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import type { RequirementGroup } from '../curriculum/api.js';
import { focusDialogOpener } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { currentTermNow, sameTerm, termName } from '../terms.js';
import { nextTerm, type Row } from './board.js';
import { TERM_CODES_MESSAGES } from './term-codes-messages.js';
import TermCodesList from './TermCodesList.vue';

const props = defineProps<{ row: Row; groups: readonly RequirementGroup[] }>();
const locale = useLocale();
const m = useMessages(TERM_CODES_MESSAGES);
const titleId = useId();
const open = ref(false);
function openCodes(event: MouseEvent): void {
  focusDialogOpener(event);
  open.value = true;
}
const placements = computed(() => props.row.tiles.map((tile) => tile.placement));
const offered = computed(() => sameTerm(props.row.term, nextTerm(currentTermNow())) && placements.value.some((placement) => placement.courseCode));
</script>

<template>
  <template v-if="offered">
    <button class="btn sm list-codes" type="button" data-test="list-term-codes" @click="openCodes"><Icon name="copy" size="sm" />{{ m.copyCodes }}</button>
    <ModalDialog :open="open" :labelledby="titleId" :title="m.heading(termName(row.term, locale.lang))" @close="open = false">
      <TermCodesList :placements="placements" :groups="groups" />
    </ModalDialog>
  </template>
</template>

<style scoped>
.list-codes {
  justify-self: start;
}
</style>
