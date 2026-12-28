<script setup lang="ts">
import BrandLink from '../shell/BrandLink.vue';
import LangButton from '../shell/LangButton.vue';
import { CONTENT_ID } from '../shell/skip.js';
import ThemeButton from '../shell/ThemeButton.vue';

defineProps<{ title: string }>();
defineSlots<{ default(): unknown; other(): unknown }>();
</script>

<template>
  <div class="auth">
    <div class="auth-top">
      <BrandLink :to="{ name: 'home' }" />
      <div class="auth-tools">
        <ThemeButton icon-only class="btn sm ghost icon-only" />
        <LangButton short class="btn sm ghost" />
      </div>
    </div>
    <div :id="CONTENT_ID" class="auth-content" tabindex="-1">
      <div class="card auth-card">
        <h1>{{ title }}</h1>
        <slot />
      </div>
      <p class="auth-other"><slot name="other" /></p>
    </div>
  </div>
</template>

<style scoped>
.auth { min-height: 100vh; display: grid; align-content: start; padding: 16px 16px 48px; }
.auth-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: min(860px, 100%); margin: 0 auto; }
.auth-tools { display: flex; gap: 8px; align-items: center; }
.auth-tools :deep(.ico .icon) { width: 16px; height: 16px; }
.auth-content { width: min(440px, 100%); margin: clamp(22px, 6vh, 48px) auto 0; display: grid; gap: 16px; }
.auth-content:focus { outline: none; }
.auth-card { display: grid; gap: 16px; }
.auth-card :deep(form) { display: grid; gap: 12px; }
.auth-card :deep(.input) { min-height: 44px; }
.auth-card :deep(.last-messages) { display: grid; margin-top: 4px; grid-template-columns: minmax(0, 1fr); }
.auth-card :deep(.last-messages > *) { grid-area: 1 / 1; }
.auth-other { text-align: center; font-size: var(--fs-md); color: var(--ink-2); }
@media (max-width: 480px) {
  .auth-card :deep(.form-msg) { min-height: 68px; }
}
</style>
