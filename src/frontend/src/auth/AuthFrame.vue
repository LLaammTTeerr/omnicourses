<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import BrandLink from '../shell/BrandLink.vue';
import LangButton from '../shell/LangButton.vue';
import { CONTENT_ID } from '../shell/skip.js';
import ThemeButton from '../shell/ThemeButton.vue';

const props = defineProps<{ title: string; failed?: boolean }>();
defineSlots<{ default(): unknown; other(): unknown; failure(): unknown }>();
const answer = ref<HTMLElement | null>(null);

watch(
  () => props.failed,
  async (failed) => {
    await nextTick();
    if (failed) answer.value?.scrollIntoView?.({ block: 'nearest' });
  },
  { flush: 'post' },
);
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
        <p class="auth-other"><slot name="other" /></p>
      </div>
      <div ref="answer" class="form-msg auth-answer"><slot v-if="failed" name="failure" /></div>
    </div>
  </div>
</template>

<style scoped>
.auth { min-height: 100vh; display: grid; align-content: start; padding: 16px 16px 48px; }
.auth-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: min(860px, 100%); margin: 0 auto; }
.auth-tools { display: flex; gap: 8px; align-items: center; }
.auth-content { width: min(440px, 100%); margin: clamp(22px, 6vh, 48px) auto 0; display: grid; gap: 16px; }
.auth-content:focus { outline: none; }
.auth-card { display: grid; gap: 16px; }
.auth-card :deep(form) { display: grid; gap: 12px; }
.auth-answer { align-content: start; scroll-margin: 16px; }
.auth-other { text-align: center; font-size: var(--fs-md); color: var(--ink-2); }
</style>
