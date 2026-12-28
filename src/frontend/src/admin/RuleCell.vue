<script setup lang="ts">
import Icon from '../shell/Icon.vue';

defineProps<{ editLabel: string; editTest: string; disabled: boolean }>();
const emit = defineEmits<{ edit: [from: Event] }>();
</script>

<template>
  <td data-own-selection>
    <div class="rule">
      <div class="rule-value"><slot /></div>
      <button class="btn sm ghost icon-only rule-edit" type="button" :disabled="disabled" :aria-label="editLabel" :title="editLabel" :data-test="editTest" @click="emit('edit', $event)"><Icon name="edit" size="sm" /></button>
    </div>
  </td>
</template>

<style scoped>
.rule { display: flex; align-items: center; justify-content: space-between; gap: 2px; }
.rule-value { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }
.rule-edit { color: var(--ink-3); flex: none; }
@media (min-width: 1100px) { .rule .rule-edit { width: 26px; } }
.rule-edit:hover, .rule-edit:focus-visible { color: var(--ink); }
</style>
