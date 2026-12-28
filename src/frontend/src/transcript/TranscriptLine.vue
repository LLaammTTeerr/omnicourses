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
      <span v-if="other" class="mark" data-test="other-attempt" :title="other.title"><Icon name="refresh" size="sm" />{{ other.term }}</span>
      <span v-if="outside" class="mark" :title="m.notInCurriculum"><Icon name="info" size="sm" />{{ m.outside }}</span>
    </span>
    <span :class="['line-result', { failed }]" :title="failed && grade ? m.results.fail : undefined">
      <Icon v-if="failed" name="x" size="sm" />
      <span v-if="failed" :class="{ 'sr-only': grade }">{{ m.results.fail }}</span>
      <span v-else-if="word" class="word">{{ word }}</span>
      <b v-if="grade">{{ ' ' }}{{ grade }}</b>
    </span>
    <Icon name="edit" size="sm" class="pen" />
  </button>
</template>

<style scoped>
.record {
  width: 100%; min-height: 64px; display: grid; grid-template-columns: auto auto minmax(0, 1fr) 88px 16px; grid-template-areas: 'name name name result pen' 'code credits marks marks marks'; gap: 4px 12px; align-items: center;
  padding: 8px 12px; border: 0; border-radius: inherit; background: none; color: inherit; font: inherit; font-size: var(--fs-md); text-align: left; cursor: pointer; transition: background-color var(--dur-small) var(--ease-out);
}
.record:focus-visible { outline: 2px solid var(--info); outline-offset: -2px; }
.line-code { grid-area: code; min-width: 0; }
.line-name { grid-area: name; min-width: 0; font-weight: 600; overflow-wrap: anywhere; }
.line-credits { grid-area: credits; color: var(--ink-2); text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.marks { grid-area: marks; display: flex; flex-wrap: wrap; gap: 0 12px; min-width: 0; white-space: nowrap; }
.mark { display: inline-flex; align-items: center; gap: 4px; font-size: var(--fs-sm); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.line-result { grid-area: result; display: flex; align-items: center; justify-content: flex-end; gap: 4px; text-align: right; font-variant-numeric: tabular-nums; }
.line-result b { font-weight: 600; white-space: nowrap; }
.word { font-size: var(--fs-sm); color: var(--ink-2); }
.failed { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
.pen { grid-area: pen; color: var(--ink-3); }
@container (min-width: 821px) {
  .record { min-height: 48px; grid-template-columns: 104px minmax(0, 1fr) 168px 56px 96px 16px; grid-template-areas: 'code name marks credits result pen'; gap: 16px; padding-inline: 16px; }
}
@media (hover: hover) { .record:hover { background: color-mix(in oklab, var(--info) 7%, transparent); } }
</style>
