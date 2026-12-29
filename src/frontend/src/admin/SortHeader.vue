<script setup lang="ts">
import Icon from '../shell/Icon.vue';

defineProps<{ label: string; order: 'ascending' | 'descending' | 'none'; number?: boolean }>();
const emit = defineEmits<{ sort: [] }>();
</script>

<template>
  <th scope="col" :aria-sort="order" :class="{ num: number }">
    <button class="sort" type="button" @click="emit('sort')">{{ label }}<Icon name="chev" size="sm" class="sort-mark" :class="order" /></button>
  </th>
</template>

<style scoped>
.sort { position: relative; margin: -6px; padding: 6px 20px 6px 6px; text-align: inherit; white-space: normal; border: 0; border-radius: var(--r-xs); background: none; color: inherit; font: inherit; cursor: pointer; }
.sort:hover { color: var(--ink); }
.sort-mark { position: absolute; right: 4px; top: calc(50% - 8px); width: 14px; transform: rotate(90deg); opacity: 0.4; transition: transform var(--dur-small) var(--ease-move), opacity var(--dur-small) var(--ease-out); }
.sort:hover .sort-mark, .sort:focus-visible .sort-mark { opacity: 0.7; }
.sort-mark.ascending, .sort-mark.descending { opacity: 1; }
.sort-mark.ascending { transform: rotate(-90deg); }
</style>
