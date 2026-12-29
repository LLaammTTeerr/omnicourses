<script setup lang="ts">
import EntryFrame from './EntryFrame.vue';

defineProps<{ title: string }>();
defineSlots<{ default(): unknown; other(): unknown }>();
</script>

<template>
  <EntryFrame>
    <div class="auth">
      <div class="auth-head">
        <h1>{{ title }}</h1>
        <p class="auth-other"><slot name="other" /></p>
      </div>
      <slot />
    </div>
  </EntryFrame>
</template>

<style scoped>
.auth { display: grid; gap: 22px; }
.auth-head { display: grid; gap: 8px; }
.auth :deep(form) { display: grid; gap: 8px; }
.auth-other { font-size: var(--fs-md); color: var(--ink-2); }
</style>
