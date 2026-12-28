<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { HOME_SIGNED_IN } from '../auth/redirect.js';
import { useAdminAccess } from '../admin/access.js';
import { useAuth } from '../auth/store.js';
import { vGlide } from '../components/glide.js';
import HelpEntry from '../help/HelpEntry.vue';
import { LANGUAGES, useLocale, useMessages } from '../locale.js';
import NotificationPreview from '../notifications/NotificationPreview.vue';
import SearchEntry from '../search/SearchEntry.vue';
import BrandLink from './BrandLink.vue';
import HistoryButtons from './HistoryButtons.vue';
import Icon from './Icon.vue';
import LangButton from './LangButton.vue';
import { SHELL_MESSAGES } from './messages.js';
import { listed, NAV, useCurrentNav } from './nav.js';
import { firstCharacter } from './initial.js';
import { isSidebarKey, SIDEBAR_KEY, useSidebar } from './sidebar.js';
import { useTheme } from './theme.js';
import ThemeButton from './ThemeButton.vue';

const AVATAR_INITIALS = 2;

const auth = useAuth();
const access = useAdminAccess();
const locale = useLocale();
const sidebar = useSidebar();
const theme = useTheme();
const m = useMessages(SHELL_MESSAGES);

const nav = computed(() => listed(NAV, access.any).filter((item) => item.sidebar));
const currentNav = useCurrentNav();
const initials = computed(() =>
  (auth.user?.displayName ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(-AVATAR_INITIALS)
    .map((word) => firstCharacter(word).toUpperCase())
    .join(''),
);
const tip = (text: string) => (sidebar.mini ? text : undefined);
const nextThemeLabel = computed(() => (theme.theme === 'dark' ? m.value.toLight : m.value.toDark));
const nextLangLabel = computed(() => LANGUAGES[LANGUAGES[locale.lang].other].name);

function onKey(event: KeyboardEvent): void {
  if (isSidebarKey(event)) sidebar.toggle();
}
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <header class="side">
    <div class="side-top">
      <BrandLink :to="HOME_SIGNED_IN" />
      <HistoryButtons class="side-history" />
      <button type="button" class="collapse-toggle" :aria-pressed="sidebar.mini" :aria-label="m.collapse" :aria-keyshortcuts="SIDEBAR_KEY" :title="`${sidebar.mini ? m.expand : m.collapse} (${SIDEBAR_KEY})`" data-test="collapse-sidebar" @click="sidebar.toggle()">
        <Icon name="panel" />
      </button>
    </div>
    <nav v-glide class="nav" :aria-label="m.nav">
      <RouterLink v-for="item in nav" :key="item.route" :to="{ name: item.route }" active-class="" :aria-current="currentNav === item.route ? 'page' : undefined" :title="tip(item.label[locale.lang])" :data-test="`nav-${item.route}`">
        <span class="ico"><Icon :name="item.icon" /></span><span class="tx">{{ item.label[locale.lang] }}</span>
      </RouterLink>
    </nav>
    <div class="side-foot">
      <SearchEntry :compact="sidebar.mini" />
      <HelpEntry :compact="sidebar.mini" />
      <ThemeButton class="side-toggle" :title="tip(nextThemeLabel)" />
      <LangButton class="side-toggle" :title="tip(nextLangLabel)" />
      <NotificationPreview :compact="sidebar.mini" />
      <RouterLink v-if="auth.user" class="me" :to="{ name: 'settings' }" active-class="" :aria-current="currentNav === 'settings' ? 'page' : undefined" :title="tip(auth.user.displayName)" data-test="profile">
        <span class="avatar" aria-hidden="true">{{ initials }}</span>
        <span class="tx"><b>{{ auth.user.displayName }}</b><small>{{ auth.user.email }}</small></span>
      </RouterLink>
    </div>
  </header>
</template>

<style scoped>
.side {
  position: sticky; top: 0; height: 100dvh; display: flex; flex-direction: column; gap: 6px;
  padding: 20px 16px 16px; background: var(--surface); border-right: 1px solid var(--edge);
  overflow-y: auto; overflow-x: hidden; scrollbar-width: none;
}
.side-top { position: relative; flex: none; display: flex; align-items: center; height: 40px; margin-bottom: 12px; }
.side-top :deep(.brand) { gap: 8px; padding-left: 2px; transition: opacity var(--dur-small) var(--ease-out), visibility 0s; }
.collapse-toggle {
  position: absolute; right: 0; top: 0; display: grid; place-items: center; width: 28px; height: 40px; padding: 0; border: 0; border-radius: var(--r-sm);
  background: none; color: var(--ink-3); cursor: pointer;
}
.collapse-toggle .icon { width: 18px; height: 18px; }
.side-history { flex: none; gap: 0; margin: 0 28px 0 auto; }
.side-history :deep(.btn.sm.icon-only) { width: 24px; }
.side-mini .side-top { flex-direction: column; height: auto; }
.side-mini .side-top :deep(.brand) { flex: none; align-self: flex-start; height: 40px; }
.side-mini .collapse-toggle { width: 40px; }
.side-mini .side-history { flex-direction: column; margin: 0; }
.side-mini .side-history :deep(.btn.sm.icon-only) { width: 40px; }
.nav { --glide-paint: var(--surface-3); flex: 0 1 auto; min-height: 114px; margin: -4px; padding: 4px; overflow-y: auto; scrollbar-width: none; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; gap: 3px; }
.nav a, .side :deep(.side-toggle) {
  display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 7px 10px; border-radius: var(--r-sm); text-decoration: none;
  font-weight: 500; font-size: var(--fs-md); line-height: var(--label-line); color: var(--ink-2); white-space: nowrap; overflow: hidden; position: relative;
}
.nav a, .collapse-toggle, .me, .side :deep(.side-toggle) { transition: background-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out); }
.side :deep(.side-toggle) { border: 0; background: none; cursor: pointer; text-align: left; width: 100%; color: var(--ink-3); }
@media (hover: hover) {
  .nav a:hover, .collapse-toggle:hover, .side :deep(.side-toggle:hover) { background: var(--surface-2); color: var(--ink); }
  .me:hover { background: var(--surface-3); }
}
.nav a:active, .collapse-toggle:active, .side :deep(.side-toggle:active), .me:active { background: var(--surface-3); transition-duration: var(--dur-press); }
.nav a[aria-current='page'] { background: var(--surface-3); color: var(--ink); font-weight: 600; }
.side :deep(.ico) { width: 20px; height: 20px; display: grid; place-items: center; color: var(--ink-3); flex: none; }
.nav a[aria-current='page'] .ico { color: var(--info); }
.side :deep(.ico .icon) { width: 18px; height: 18px; }
.side :deep(.tx) { white-space: nowrap; transition: opacity var(--dur-small) var(--ease-out); }
.side-foot { margin-top: auto; flex: none; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; padding-top: 16px; }
.me { display: flex; align-items: center; gap: 10px; padding: 9px 6px; margin-top: 7px; border-radius: var(--r-sm); background: var(--surface-2); text-decoration: none; overflow: hidden; }
.me[aria-current='page'] { background: var(--surface-3); }
.me .tx { flex: none; width: calc(var(--side-open) - 32px - 12px - 28px - 10px); }
.me b { display: block; font-size: var(--fs-md); font-weight: 600; line-height: 1.25; white-space: normal; overflow-wrap: anywhere; }
.me small { display: block; color: var(--ink-2); font-size: var(--fs-xs); overflow: hidden; text-overflow: ellipsis; }
.avatar {
  width: 28px; height: 28px; border-radius: var(--r-pill); display: grid; place-items: center; flex: none;
  background: var(--surface-3); color: var(--ink); font-weight: 600; font-size: var(--fs-xs);
}
.me[aria-current='page'] .avatar { background: var(--acc-bg); color: var(--acc-ink); }

:global(.side-mini) { --side: 72px; }
.side-mini .side :deep(.tx), .side-mini .side-top :deep(.brand) { opacity: 0; }
.side-mini .side-top :deep(.brand) { visibility: hidden; transition: opacity var(--dur-press) var(--ease-out), visibility 0s var(--dur-press); }
.side-mini .me:not([aria-current='page']) { background: none; }
</style>
