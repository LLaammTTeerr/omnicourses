<script setup lang="ts">
import { computed } from 'vue';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import type { CourseStatus } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { formatGrade } from './present.js';

const CHIPS: Partial<Record<CourseStatus, { tone: string; icon: IconName }>> = {
  failed: { tone: 'bad', icon: 'alert' },
  in_progress: { tone: 'info', icon: 'clock' },
};

const props = defineProps<{ status: CourseStatus; result: string | null; grade: number | null; quietNotTaken?: boolean }>();
const locale = useLocale();
const m = useMessages(AUDIT_MESSAGES);

const label = computed(() => (props.status === 'passed' && props.result === 'exempt' ? m.value.results.exempt : m.value.statuses[props.status]));
const chip = computed(() => CHIPS[props.status]);
const plainPass = computed(() => props.status === 'passed' && props.grade !== null);
</script>

<template>
  <span class="outcome">
    <span v-if="chip" :class="['chip', chip.tone]"><Icon :name="chip.icon" size="sm" />{{ label }}</span>
    <template v-else-if="status === 'passed'">
      <Icon name="check" size="sm" class="tick" /><span :class="{ 'sr-only': plainPass }">{{ label }}</span>
    </template>
    <span v-else :class="quietNotTaken && status === 'not_taken' ? 'sr-only' : 't2'">{{ label }}</span>
    <b v-if="grade !== null">{{ ' ' }}{{ formatGrade(grade, locale.lang) }}</b>
  </span>
</template>

<style scoped>
.outcome { display: inline-flex; align-items: center; justify-content: flex-end; gap: 8px; font-size: var(--fs-md); white-space: nowrap; }
.tick { color: var(--ok); }
b { min-width: 2.6ch; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
</style>
