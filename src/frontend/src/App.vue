<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import { useAdminAccess, useGrantsFollowSession } from './admin/access.js';
import { useAuth } from './auth/store.js';
import RestoredAccountNotice from './auth/RestoredAccountNotice.vue';
import VerifyEmailNotice from './auth/VerifyEmailNotice.vue';
import { useMainAction } from './components/main-action.js';
import StatusRegion from './components/StatusRegion.vue';
import { useHelp, useHelpShortcut } from './help/store.js';
import { useMessages } from './locale.js';
import { useUnreadPolling } from './notifications/store.js';
import { useFocusOnPress } from './pressed-focus.js';
import { arrivingRoute } from './router.js';
import { useSearchShortcut } from './search/shortcut.js';
import AppSidebar from './shell/AppSidebar.vue';
import { SHELL_MESSAGES } from './shell/messages.js';
import MobileBars from './shell/MobileBars.vue';
import { listed, NAV } from './shell/nav.js';
import OfflineNotice from './shell/OfflineNotice.vue';
import PublicFooter from './shell/PublicFooter.vue';
import PublicHeader from './shell/PublicHeader.vue';
import RouteSkeleton from './shell/RouteSkeleton.vue';
import { useSidebar } from './shell/sidebar.js';
import { CONTENT_ID, MAIN_ID } from './shell/skip.js';
import SkylineEnd from './shell/SkylineEnd.vue';
import { useTheme } from './shell/theme.js';
import { useToast } from './shell/toast.js';
import ToastHost from './shell/ToastHost.vue';
import TooltipHost from './shell/TooltipHost.vue';

const HelpDialog = defineAsyncComponent(() => import('./help/HelpDialog.vue'));
const SearchDialog = defineAsyncComponent(() => import('./search/SearchDialog.vue'));

const auth = useAuth();
const access = useAdminAccess();
const route = useRoute();
const router = useRouter();
const sidebar = useSidebar();
const help = useHelp();
const toast = useToast();
const m = useMessages(SHELL_MESSAGES);
useTheme();
useMainAction();
useFocusOnPress();

const routeResolved = computed(() => route.matched.length > 0);
const routeOnItsWay = computed(() => !routeResolved.value && arrivingRoute() !== null);
const layout = computed(() => {
  const wanted = (routeResolved.value ? route : arrivingRoute())?.meta.layout ?? 'public';
  if (wanted !== 'auto') return wanted;
  return (routeResolved.value ? auth.signedIn : auth.mayBeSignedIn()) ? 'app' : 'public';
});
const skipTo = computed(() => `#${routeResolved.value && layout.value === 'bare' ? CONTENT_ID : MAIN_ID}`);

watch(
  () => auth.signedIn,
  (signedIn) => {
    if (signedIn || route.meta.auth !== 'required') return;
    const next = arrivingRoute();
    const redirect = next?.meta.auth === 'required' ? next.fullPath : route.fullPath;
    toast.show(m.value.sessionEnded);
    void router.replace({ name: 'sign-in', query: { redirect } });
  },
);

useGrantsFollowSession();
useUnreadPolling();
const helpWanted = ref(false);
watch(() => help.open, (open) => (helpWanted.value ||= open));
useHelpShortcut(() => layout.value === 'app');
useSearchShortcut(() => auth.signedIn && layout.value !== 'bare');
</script>

<template>
  <a class="skip" :href="skipTo">{{ m.skip }}</a>
  <div :class="['frame', `frame-${layout}`, { 'side-mini': layout === 'app' && sidebar.mini }]">
    <PublicHeader v-if="layout === 'public'" />
    <AppSidebar v-if="layout === 'app'" />
    <div :class="['column', { paper: !route.meta.backdrop || route.meta.backdrop === 'paper' }]">
      <MobileBars v-if="layout === 'app'" part="top" />
      <main :id="MAIN_ID" tabindex="-1">
        <StatusRegion class="sr-only">{{ routeOnItsWay ? m.pageLoading : '' }}</StatusRegion>
        <RouteSkeleton v-if="routeOnItsWay && layout === 'app'" />
        <OfflineNotice />
        <RestoredAccountNotice />
        <VerifyEmailNotice v-if="layout === 'app'" />
        <RouterView v-slot="{ Component, route: shown }">
          <KeepAlive><component :is="Component" v-if="shown.meta.keepAlive" :key="shown.name ?? shown.path" /></KeepAlive>
          <component :is="Component" v-if="!shown.meta.keepAlive" />
        </RouterView>
      </main>
      <SkylineEnd v-if="routeResolved && route.meta.backdrop !== 'none' && route.meta.backdrop !== 'paper'" />
    </div>
    <PublicFooter v-if="layout === 'public' && routeResolved" />
  </div>
  <MobileBars v-if="layout === 'app'" part="tabs" />
  <SearchDialog v-if="auth.user" :key="auth.user.id" :screens="listed(NAV, access.any)" />
  <HelpDialog v-if="helpWanted && layout === 'app'" />
  <ToastHost />
  <TooltipHost />
</template>

<style>
#main:focus { outline: none; }
@media screen {
  .frame-public { display: flex; flex-direction: column; min-height: 100dvh; }
  .frame-public .column { flex: 1; }
  .column { display: flex; flex-direction: column; }
  .column > #main { flex: 1 0 auto; }
  .frame-public #main { padding: 32px max(clamp(16px, 4vw, 48px), var(--safe-right)) 80px max(clamp(16px, 4vw, 48px), var(--safe-left)); }
  .frame-app {
    display: grid; grid-template-columns: var(--side) minmax(0, 1fr); min-height: 100dvh;
    transition: grid-template-columns var(--dur-large) var(--ease-sheet);
  }
  .frame-app .column { min-width: 0; min-height: 100dvh; }
  .frame-app #main { padding: 28px max(clamp(16px, 3.2vw, 44px), var(--safe-right)) 80px max(clamp(16px, 3.2vw, 44px), var(--safe-left)); }
  .frame #main:has(+ .skyline) { padding-bottom: 0; }
}
.paper {
  --head-clear: 156px;
  background:
    linear-gradient(var(--bg) var(--head-clear), transparent) 0 0 / 100% calc(var(--head-clear) + 48px) no-repeat,
    linear-gradient(90deg, var(--paper-bold) 1px, transparent 1px) 0 0 / 56px 56px,
    linear-gradient(var(--paper-bold) 1px, transparent 1px) 0 0 / 56px 56px,
    linear-gradient(90deg, var(--paper-fine) 1px, transparent 1px) 0 0 / 14px 14px,
    linear-gradient(var(--paper-fine) 1px, transparent 1px) 0 0 / 14px 14px;
}
@media print, (forced-colors: active) { .paper { background: none; } }
@media screen and (max-width: 960px) {
  .frame-app { display: block; }
  .frame-app .side { display: none; }
  .frame-app #main { padding-top: 20px; padding-bottom: max(110px, var(--tabbar-reserve)); }
  .frame-app .paper { --head-clear: calc(var(--topbar-height, 55px) + 120px); }
}
@media print {
  body > :not(#app), .skip, .frame ~ *, .frame > :not(.column), .column > :not(#main) { display: none !important; }
  #main { padding-right: 1px; }
}
</style>
