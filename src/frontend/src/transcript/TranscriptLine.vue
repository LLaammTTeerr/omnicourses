<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { TRANSCRIPT_MESSAGES } from './messages.js';
import type { Problem } from './rows.js';

defineProps<{
  problemsId: string;
  position: number;
  problems: readonly Problem[];
  outside: boolean;
  inProgress: boolean;
  failed: boolean;
  added: boolean;
  changedFrom: string | null;
  other: { term: string; title: string } | null;
}>();

const m = useMessages(TRANSCRIPT_MESSAGES);
</script>

<template>
  <div class="marks">
    <span v-if="problems.length" :id="problemsId" class="chip bad" :data-test="`problems-${position}`">{{ m.needsFix }} {{ problems.map((problem) => m.problems[problem]).join(', ') }}</span>
    <span v-if="outside" class="chip warn" data-test="not-in-curriculum">{{ m.notInCurriculum }}</span>
    <span v-if="inProgress" class="chip info">{{ m.results.in_progress }}</span>
    <span v-if="failed" class="chip bad" data-test="failed">{{ m.results.fail }}</span>
    <span v-if="added" class="chip ok" data-test="added-mark">{{ m.addedRow }}</span>
    <span v-if="changedFrom !== null" class="chip warn" data-test="changed-mark">{{ m.changedRow(changedFrom) }}</span>
    <span v-if="other" class="chip" data-test="other-attempt" :title="other.title"><Icon name="refresh" size="sm" />{{ other.term }}</span>
  </div>
</template>

<style scoped>
.marks { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.marks:empty { display: none; }
.marks .chip { max-width: 100%; min-height: 22px; padding: 1px 9px; border-width: 0; border-radius: var(--r-sm); white-space: normal; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
</style>
