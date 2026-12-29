<script setup lang="ts">
import { computed } from 'vue';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { CourseStatus } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { formatGrade } from './present.js';

const props = defineProps<{ status: CourseStatus; result: string | null; grade: number | null; quietNotTaken?: boolean }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);

const label = computed(() => (props.status === 'passed' && props.result === 'exempt' ? m.value.results.exempt : m.value.statuses[props.status]));
const graded = computed(() => props.grade !== null);
const quiet = computed(() => graded.value || (props.quietNotTaken && props.status === 'not_taken'));
</script>

<template>
  <span :class="['outcome', status]" :title="graded && status === 'failed' ? label : undefined">
    <Icon v-if="status === 'failed'" name="x" size="sm" />
    <span :class="quiet ? 'sr-only' : 'word'">{{ label }}</span>
    <b v-if="graded">{{ ' ' }}{{ formatGrade(grade, locale.lang) }}</b>
  </span>
</template>

<style scoped>
.outcome { display: flex; align-items: center; justify-content: flex-end; gap: 4px; text-align: right; font-variant-numeric: tabular-nums; }
.word { font-size: var(--fs-sm); color: var(--ink-2); }
.failed, .failed .word { color: color-mix(in oklab, var(--bad) 80%, var(--ink)); }
b { font-weight: 600; white-space: nowrap; }
</style>
