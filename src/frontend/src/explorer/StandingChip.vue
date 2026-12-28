<script setup lang="ts">
import type { CourseReadiness, TranscriptCourseStatus } from '../curriculum/api.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { EXPLORER_MESSAGES } from './messages.js';

type Standing = TranscriptCourseStatus | CourseReadiness;

const LOOK: Record<Standing, { tone: string; icon: IconName }> = {
  passed: { tone: 'ok', icon: 'check' },
  in_progress: { tone: 'info', icon: 'clock' },
  failed: { tone: 'bad', icon: 'alert' },
  available: { tone: 'ok', icon: 'unlock' },
  locked: { tone: 'warn', icon: 'lock' },
};

defineProps<{ standing: Standing }>();
const m = useMessages(EXPLORER_MESSAGES);
</script>

<template>
  <span :class="['chip', LOOK[standing].tone]"><Icon :name="LOOK[standing].icon" size="sm" />{{ m.standings[standing] }}</span>
</template>
