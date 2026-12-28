<script setup lang="ts">
import BrandLink from '../shell/BrandLink.vue';
import LangButton from '../shell/LangButton.vue';
import { CONTENT_ID } from '../shell/skip.js';
import ThemeButton from '../shell/ThemeButton.vue';

defineProps<{ tone: 'ink' | 'phys' }>();
</script>

<template>
  <div class="auth">
    <div class="auth-form">
      <div class="auth-tools">
        <ThemeButton icon-only class="btn sm ghost icon-only" />
        <LangButton short class="btn sm ghost" />
      </div>
      <div class="inner">
        <BrandLink :to="{ name: 'home' }" />
        <div :id="CONTENT_ID" class="content" tabindex="-1"><slot /></div>
      </div>
    </div>
    <div :class="['auth-art', `tone-${tone}`]" aria-hidden="true">
      <div class="quote"><slot name="art" /></div>
    </div>
  </div>
</template>

<style scoped>
.auth { min-height: 100vh; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); }
.auth-form { position: relative; display: grid; align-content: center; justify-items: center; padding: 64px 16px 64px; }
.auth-tools { position: absolute; top: 14px; right: 16px; display: flex; gap: 6px; }
.auth-tools :deep(.ico) { display: grid; place-items: center; }
.auth-tools :deep(.ico .icon) { width: 16px; height: 16px; }
.auth-form .inner, .auth-form .content { width: min(420px, 100%); display: grid; gap: 18px; }
.auth-form .content:focus { outline: none; }
.auth-form :deep(h1) { font-size: clamp(var(--fs-2xl), 3vw, var(--fs-3xl)); }
.auth-form :deep(.lead) { margin-top: 8px; }
.auth-form :deep(.auth-fields) { display: grid; gap: 14px; }
.auth-form :deep(.auth-fields .field > label) { font-weight: 600; font-size: var(--fs-md); }
.auth-art { position: relative; overflow: hidden; border-left: 1px solid var(--edge); display: grid; place-items: center; padding: 40px; }
.auth-art.tone-ink { background: #111827; color: #fff; }
.auth-art.tone-phys { background: var(--phys); color: #fff; }
.auth-art .quote { max-width: 420px; display: grid; gap: 14px; }
.auth-art .quote :deep(b) { font: 700 clamp(var(--fs-3xl), 3vw, var(--fs-hero))/1.08 var(--display); letter-spacing: -0.03em; }
.auth-art :deep(.chip) { background: #fff; color: #14161e; justify-self: start; }
.auth-form :deep(.error-list) { margin: 4px 0 0; padding-left: 1.2em; }
@media (max-width: 960px) {
  .auth { grid-template-columns: 1fr; }
  .auth-art { display: none; }
}
</style>
