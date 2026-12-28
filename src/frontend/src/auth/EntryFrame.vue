<script setup lang="ts">
import BrandLink from '../shell/BrandLink.vue';
import LangButton from '../shell/LangButton.vue';
import { CONTENT_ID } from '../shell/skip.js';
import ThemeButton from '../shell/ThemeButton.vue';
import EntryArt from './EntryArt.vue';

defineSlots<{ default(): unknown; tools?(): unknown }>();
</script>

<template>
  <div class="entry">
    <div class="entry-form">
      <div :class="['entry-top', { crowded: $slots.tools }]">
        <BrandLink :to="{ name: 'home' }" />
        <div class="entry-tools">
          <ThemeButton icon-only class="btn sm ghost icon-only" />
          <LangButton short class="btn sm ghost" />
          <slot name="tools" />
        </div>
      </div>
      <div :id="CONTENT_ID" class="entry-content" tabindex="-1"><slot /></div>
    </div>
    <div class="entry-art" aria-hidden="true"><EntryArt /></div>
  </div>
</template>

<style scoped>
.entry { --tallest-form: 640px; --top-bar: 54px; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); min-height: 100vh; }
.entry-form { padding: 22px 22px 48px; }
.entry-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.entry-tools { display: flex; align-items: center; gap: 8px; }
.entry-content { width: min(400px, 100%); margin: max(32px, (100vh - var(--tallest-form)) / 2 - var(--top-bar)) auto 0; }
.entry-content:focus { outline: none; }
.entry-art { position: sticky; top: 0; height: 100vh; overflow: hidden; background: var(--acc); }
@media (max-width: 960px) {
  .entry { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(120px, 1fr); }
  .entry-form { padding: 16px 16px 32px; }
  .entry-content { margin-top: 32px; }
  .entry-art { position: relative; height: auto; }
  .entry-art :deep(svg) { position: absolute; inset: 0; }
}
@media (max-width: 420px) {
  .crowded :deep(.brand .name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
</style>

<style>
:root[data-page-change] .entry-art { view-transition-name: entry-art; }
::view-transition-group(entry-art) { animation: none; }
::view-transition-old(entry-art) { animation: page-fade-out var(--dur-small) var(--ease-out) both; mix-blend-mode: normal; }
::view-transition-new(entry-art) { animation: page-fade-in var(--dur-small) var(--ease-out) both; mix-blend-mode: normal; }
::view-transition-old(entry-art):not(:only-child) { display: none; }
::view-transition-new(entry-art):not(:only-child) { animation: none; }
</style>
