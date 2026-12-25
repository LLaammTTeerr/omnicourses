<script setup lang="ts">
import { computed, ref, useId } from 'vue';
import ModalDialog from '../components/ModalDialog.vue';
import type { RequirementGroup } from '../curriculum/api.js';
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
const placements = computed(() => props.row.tiles.map((tile) => tile.placement));
const offered = computed(() => sameTerm(props.row.term, nextTerm(currentTermNow())) && placements.value.some((placement) => placement.courseCode));
</script>

<template>
  <template v-if="offered">
    <button class="btn sm list-codes" type="button" data-test="list-term-codes" @click="open = true"><Icon name="copy" size="sm" />{{ m.copyCodes }}</button>
    <ModalDialog class="codes-modal" :open="open" :labelledby="titleId" @close="open = false">
      <div class="codes-head">
        <h2 :id="titleId">{{ m.heading(termName(row.term, locale.lang)) }}</h2>
        <button class="btn sm ghost icon-only" type="button" :aria-label="m.close" :title="m.close" data-test="close-term-codes" @click="open = false">
          <Icon name="x" size="sm" />
        </button>
      </div>
      <TermCodesList :placements="placements" :groups="groups" />
    </ModalDialog>
  </template>
</template>

<style scoped>
.list-codes {
  justify-self: start;
}
.codes-modal {
  width: min(480px, calc(100vw - 24px));
  color: var(--ink);
  font-size: 15px;
}
.codes-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.codes-head h2 {
  margin: 0;
}
</style>
