<script setup lang="ts">
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';

withDefaults(defineProps<{ icon: IconName; title: string; as?: 'p' | 'h2' | 'h3'; density?: 'regular' | 'compact' }>(), { as: 'p', density: 'regular' });
defineSlots<{ default?(): unknown }>();
</script>

<template>
  <div class="empty-state" :class="density">
    <span class="empty-icon"><Icon :name="icon" size="lg" /></span>
    <component :is="as" class="empty-title">{{ title }}</component>
    <div v-if="$slots.default" class="empty-action"><slot /></div>
  </div>
</template>

<style scoped>
.empty-state { display: grid; justify-items: center; align-content: center; gap: 12px; padding: 32px var(--inset); text-align: center; }
.empty-icon { display: grid; place-items: center; width: 48px; height: 48px; border-radius: var(--r); background: var(--surface-2); color: var(--ink-3); }
.empty-title { margin: 0; font-size: var(--fs-body); font-weight: 600; line-height: 1.4; text-wrap: balance; overflow-wrap: anywhere; }
.empty-action { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; max-width: 100%; margin-top: 4px; }
@media (max-width: 620px) {
  .empty-state { padding-block: 22px; }
  .empty-state.compact { padding: 16px; }
  .compact .empty-action { width: 100%; }
}
</style>
