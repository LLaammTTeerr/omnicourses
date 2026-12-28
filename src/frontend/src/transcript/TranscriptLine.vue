<script setup lang="ts">
import type { GroupId } from '../groups.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { TRANSCRIPT_MESSAGES } from './messages.js';

defineProps<{
  code: string;
  name: string;
  credits: string;
  colour: GroupId | null;
  outside: boolean;
  other: { term: string; title: string } | null;
  failed: boolean;
  word: string;
  grade: string;
}>();

const m = useMessages(TRANSCRIPT_MESSAGES);
</script>

<template>
  <button type="button" class="record">
    <span class="sr-only">{{ m.edit }}{{ ' ' }}</span>
    <span class="line-code"><span :class="['code', colour && `c g-${colour}`]">{{ code }}</span></span>
    <span class="line-name">{{ name }}</span>
    <span class="line-credits">{{ m.credits(credits) }}</span>
    <span class="marks">
      <span v-if="other" class="chip" data-test="other-attempt" :title="other.title"><Icon name="refresh" size="sm" />{{ other.term }}</span>
      <span v-if="outside" class="chip warn" :title="m.notInCurriculum"><Icon name="info" size="sm" />{{ m.outside }}</span>
    </span>
    <span :class="['line-result', { failed }]" :title="failed && grade ? m.results.fail : undefined">
      <span :class="['field-look', 'word', { graded: grade }]"><Icon v-if="failed" name="x" size="sm" /><span>{{ failed ? m.results.fail : word || (grade && m.results.graded) }}</span></span>{{ ' ' }}<span class="field-look grade"><b v-if="grade">{{ grade }}</b></span>
    </span>
    <Icon name="edit" size="sm" class="pen" />
  </button>
</template>

<style scoped>
.record {
  width: 100%; min-height: 64px; display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto 16px; grid-template-areas: 'name name name result pen' 'code credits marks marks marks'; gap: 4px 12px; align-items: center;
  padding: 8px 16px; border: 0; border-radius: inherit; background: none; color: inherit; font: inherit; font-size: var(--fs-md); text-align: left; cursor: pointer; transition: background-color var(--dur-small) var(--ease-out);
}
.record:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.line-code { grid-area: code; min-width: 0; }
.line-name { grid-area: name; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.line-credits { grid-area: credits; color: var(--ink-2); text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.marks { grid-area: marks; display: flex; flex-wrap: wrap; gap: 4px 6px; min-width: 0; }
.marks .chip { min-height: 22px; padding: 0 8px; border-width: 0; font-variant-numeric: tabular-nums; }
.line-result { grid-area: result; display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-variant-numeric: tabular-nums; }
.field-look { display: inline-flex; align-items: center; gap: 4px; min-width: 0; white-space: nowrap; }
.field-look b { font-weight: 600; }
.word { font-size: var(--fs-sm); color: var(--ink-2); }
.failed .field-look { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.pen { grid-area: pen; color: var(--ink-3); }
@container (max-width: 820px) {
  .word.graded > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
@container (min-width: 821px) {
  .record { min-height: 52px; grid-template-columns: 104px minmax(0, 1fr) auto 56px 278px; grid-template-areas: 'code name marks credits result'; gap: 12px; padding: 8px 12px 8px 16px; }
  .line-name { font-weight: 500; }
  .marks { flex-wrap: nowrap; }
  .line-result { display: grid; grid-template-columns: 150px 116px; gap: 12px; }
  .field-look { min-height: var(--control-row); padding: 0 9px; border: 1px solid var(--edge-strong); border-radius: var(--r-sm); background: var(--surface); font-size: var(--fs-md); color: var(--ink); }
  .grade { justify-content: flex-end; }
  .grade:empty { justify-content: flex-start; border-color: transparent; background: none; }
  .grade:empty::before { content: '–'; color: var(--ink-3); }
  .pen { display: none; }
}
@media (hover: hover) { .record:hover { background: color-mix(in oklab, var(--info) 7%, transparent); } }
</style>
