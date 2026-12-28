<script setup lang="ts">
import { groupClass, type GroupId } from '../groups.js';

defineProps<{ group: GroupId; size?: 'xs' | 'sm' }>();
</script>

<template>
  <span :class="['glyph', size, groupClass(group)]" aria-hidden="true"></span>
</template>

<style scoped>
.glyph.glyph { width: 14px; height: 14px; border-radius: var(--r-pill); background: var(--c); box-shadow: none; }
.glyph.sm { width: 13px; height: 13px; }
.glyph.xs { width: 12px; height: 12px; }
</style>
