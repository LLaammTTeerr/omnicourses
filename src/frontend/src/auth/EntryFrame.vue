<script setup lang="ts">
import BrandLink from '../shell/BrandLink.vue';
import LangButton from '../shell/LangButton.vue';
import SkylineEnd from '../shell/SkylineEnd.vue';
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
    <div class="entry-art" aria-hidden="true"><EntryArt /><SkylineEnd class="entry-skyline" /></div>
  </div>
</template>

<style scoped>
.entry { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); min-height: 100dvh; }
.entry-form { display: flex; flex-direction: column; padding: 22px 22px 48px; }
.entry-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.entry-tools { display: flex; align-items: center; gap: 8px; }
.entry-content { width: min(400px, 100%); margin: auto; padding-top: 22px; }
.entry-content:focus { outline: none; }
.entry-art { position: sticky; top: 0; height: 100dvh; overflow: hidden; background: var(--acc); }
.entry-skyline {
  --info: var(--acc-ink); --bg: var(--acc); --skyline-ink: 80%;
  --skyline-far: color-mix(in srgb, var(--info) 30%, var(--bg)); --skyline-mid: color-mix(in srgb, var(--info) 55%, var(--bg));
  position: absolute; inset: auto 0 0;
}
@media (min-width: 961px) {
  .entry-art :deep(.entry-squares) { mask: linear-gradient(#000 25%, transparent 60%); }
  .entry-skyline :deep(.wide) { display: none; }
  .entry-skyline :deep(.narrow) { display: block; }
}
:root[data-page-change] .entry-art { view-transition-name: entry-art; }
@media (max-width: 960px) {
  .entry { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(120px, 1fr); }
  .entry-form { padding: 16px 16px 32px; }
  .entry-content { margin: 0 auto; }
  .entry-art { position: relative; height: auto; }
  .entry-art :deep(.entry-squares) { position: absolute; inset: 0; }
  .entry-skyline { display: none; }
}
@media (max-width: 420px) {
  .crowded :deep(.brand .name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
</style>
