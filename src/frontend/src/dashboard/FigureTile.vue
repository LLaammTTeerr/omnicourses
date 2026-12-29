<script setup lang="ts">
defineProps<{ label: string }>();
</script>

<template>
  <div class="stat-tile figure-tile">
    <div>
      <div class="stat-label">{{ label }}</div>
      <div class="stat-value"><slot /></div>
    </div>
    <div v-if="$slots.end" class="end"><slot name="end" /></div>
  </div>
</template>

<style scoped>
.figure-tile { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; }
.end { display: flex; align-items: center; justify-content: flex-end; gap: 12px; font-size: var(--fs-sm); color: var(--ink-3); }
</style>
