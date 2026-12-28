<script setup lang="ts">
import ProgressBar from '../components/ProgressBar.vue';
import { groupClass, type GroupId } from '../groups.js';

const TOP_GRADE = 10;

defineProps<{ label: string; grade: number | null; studying: boolean; colour: GroupId | null }>();
</script>

<template>
  <div v-if="grade !== null || studying" :class="['score-bar', colour ? groupClass(colour) : 'g-none', { studying }]" aria-hidden="true">
    <ProgressBar :label="label" :max="TOP_GRADE" :value="studying ? TOP_GRADE : grade!" :tone="studying ? 'planned' : 'neutral'" amount="none" />
  </div>
</template>

<style scoped>
.g-none { --c: var(--ink-3); }
.score-bar { --row-colour: var(--c); min-width: 0; }
.score-bar > * { pointer-events: none; }
.score-bar :deep(.progress-part) { --c: var(--row-colour); }
.studying :deep(.progress-part) { border-radius: var(--r-pill); }
</style>
