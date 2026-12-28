<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { HOME_SIGNED_IN } from '../auth/redirect.js';
import { useAuth } from '../auth/store.js';
import { useLocale, useMessages } from '../locale.js';
import BrandLink from './BrandLink.vue';
import Icon from './Icon.vue';
import LangButton from './LangButton.vue';
import { SHELL_MESSAGES } from './messages.js';
import { PUBLIC_NAV } from './nav.js';
import ThemeButton from './ThemeButton.vue';
import { useTopBarHeight } from './top-bar.js';

const auth = useAuth();
const locale = useLocale();
const route = useRoute();
const m = useMessages(SHELL_MESSAGES);
const head = useTemplateRef<HTMLElement>('head');
const menuButton = useTemplateRef<HTMLButtonElement>('menuButton');
useTopBarHeight(head);

const menuOpen = ref(false);
watch(() => route.fullPath, () => (menuOpen.value = false));

function closeOutside(event: PointerEvent): void {
  if (!head.value?.contains(event.target as Node)) menuOpen.value = false;
}

function closeWithEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || !menuOpen.value) return;
  menuOpen.value = false;
  menuButton.value?.focus();
}

onMounted(() => {
  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('keydown', closeWithEscape);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', closeOutside);
  document.removeEventListener('keydown', closeWithEscape);
});
</script>

<template>
  <header ref="head" class="pub-head">
    <BrandLink :to="{ name: 'home' }" />
    <button ref="menuButton" class="btn ghost icon-only menu-button" type="button" :aria-label="m.menu" aria-controls="public-menu" :aria-expanded="menuOpen" @click="menuOpen = !menuOpen">
      <Icon :name="menuOpen ? 'x' : 'menu'" size="sm" />
    </button>
    <div id="public-menu" :class="['menu', { open: menuOpen }]">
      <nav class="pub-nav" :aria-label="m.nav">
        <RouterLink v-for="item in PUBLIC_NAV" :key="item.route" :to="{ name: item.route }" @click="menuOpen = false"><Icon :name="item.icon" size="sm" class="nav-icon" />{{ item.label[locale.lang] }}</RouterLink>
      </nav>
      <ThemeButton icon-only class="btn ghost icon-only wide-only" />
      <LangButton short class="btn ghost wide-only" />
      <ThemeButton class="menu-row" />
      <LangButton class="menu-row" />
    </div>
    <div class="end">
      <RouterLink v-if="auth.signedIn" class="btn primary" :to="HOME_SIGNED_IN">{{ m.openApp }}</RouterLink>
      <template v-else>
        <RouterLink class="btn ghost sign-in" :to="{ name: 'sign-in' }">{{ m.signIn }}</RouterLink>
        <RouterLink class="btn primary sign-up" :to="{ name: 'sign-up' }">{{ m.signUp }}</RouterLink>
      </template>
    </div>
  </header>
</template>

<style scoped>
.pub-head {
  position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 8px 14px;
  padding: 10px clamp(16px, 4vw, 48px); background: color-mix(in oklab, var(--bg) 85%, transparent);
  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border-bottom: 1px solid var(--edge);
}
.menu { flex: 1; display: flex; align-items: center; gap: 6px; }
.pub-nav { display: flex; gap: 4px; margin-right: auto; }
.pub-nav a { text-decoration: none; font-weight: 600; font-size: var(--fs-md); padding: 8px 12px; border-radius: var(--r-sm); color: var(--ink-2); }
.pub-nav a.router-link-active { background: var(--surface); color: var(--ink); }
@media (hover: hover) { .pub-nav a:hover { background: var(--surface); color: var(--ink); } }
.nav-icon, .menu-row, .menu-button { display: none; }
.pub-head .end { display: flex; align-items: center; gap: 6px; }
.lang-btn, .theme-btn { cursor: pointer; }
.pub-head :deep(.ico) { display: grid; place-items: center; }
.pub-head :deep(.ico .icon) { width: 16px; height: 16px; }
@media (max-width: 860px) {
  .pub-head { gap: 8px; padding-inline: 16px; }
  .menu { gap: 2px; }
  .pub-nav { gap: 0; }
  .pub-nav a { padding-inline: 8px; }
}
@media (max-width: 720px) {
  .pub-head { gap: 8px; padding: 10px 8px 10px clamp(16px, 4vw, 48px); }
  .pub-head .end { margin-left: auto; gap: 2px; }
  .sign-up, .wide-only { display: none; }
  .btn.menu-button { order: 1; display: inline-flex; }
  .menu {
    position: absolute; top: calc(100% + 6px); right: 10px; display: grid; gap: 2px; min-width: 210px; padding: 6px;
    background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg);
    opacity: 0; visibility: hidden; transform: translateY(-4px) scale(0.95); transform-origin: 100% 0;
    transition: opacity var(--dur-press) var(--ease-out), transform var(--dur-press) var(--ease-spring), visibility 0s var(--dur-press);
  }
  .menu.open { opacity: 1; visibility: visible; transform: none; transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-spring), visibility 0s; }
  .pub-nav { display: grid; margin: 0; }
  .pub-nav a, .menu-row { display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 12px; line-height: var(--label-line); border: 0; border-radius: var(--r-sm); background: none; color: var(--ink); font-size: var(--fs-md); font-weight: 600; text-align: left; }
  .nav-icon { display: block; }
  .pub-nav a:active, .menu-row:active { background: var(--surface-3); }
}
@media (max-width: 720px) and (hover: hover) { .pub-nav a:hover, .menu-row:hover { background: var(--surface-2); } }
@media (max-width: 400px) { .pub-head { gap: 4px; padding-left: 12px; } }
</style>
