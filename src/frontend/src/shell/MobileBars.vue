<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { HOME_SIGNED_IN } from '../auth/redirect.js';
import { useAdminAccess } from '../admin/access.js';
import { useAuth } from '../auth/store.js';
import { vGlide } from '../components/glide.js';
import ModalDialog from '../components/ModalDialog.vue';
import { HELP_MESSAGES } from '../help/messages.js';
import { useHelp } from '../help/store.js';
import { useLocale, useMessages } from '../locale.js';
import NotificationPreview from '../notifications/NotificationPreview.vue';
import UnreadBadge from '../notifications/UnreadBadge.vue';
import SearchEntry from '../search/SearchEntry.vue';
import BrandLink from './BrandLink.vue';
import HistoryButtons from './HistoryButtons.vue';
import Icon from './Icon.vue';
import { firstCharacter } from './initial.js';
import LangButton from './LangButton.vue';
import { SHELL_MESSAGES } from './messages.js';
import { listed, PHONE_MORE, PHONE_TABS, useCurrentNav } from './nav.js';
import ThemeButton from './ThemeButton.vue';
import { useTopBarHeight } from './top-bar.js';

const props = defineProps<{ part: 'top' | 'tabs' }>();
const auth = useAuth();
const access = useAdminAccess();
const help = useHelp();
const helpWords = useMessages(HELP_MESSAGES);
const locale = useLocale();
const route = useRoute();
const m = useMessages(SHELL_MESSAGES);
const initial = computed(() => firstCharacter(auth.user?.displayName.trim() ?? '').toUpperCase());
useTopBarHeight(useTemplateRef<HTMLElement>('top'));

const moreOpen = ref(false);
const more = computed(() => listed(PHONE_MORE, access.any));
const currentNav = useCurrentNav();
const inMore = computed(() => more.value.some((item) => item.route === currentNav.value));
watch(() => route.fullPath, () => (moreOpen.value = false));

function openMore(button: HTMLButtonElement): void {
  button.focus({ preventScroll: true });
  moreOpen.value = true;
}

async function openHelp(): Promise<void> {
  moreOpen.value = false;
  await nextTick();
  help.show();
}

function reachesTabBarReserve(control: Element): boolean {
  const viewport = document.documentElement;
  const reserve = Number.parseFloat(getComputedStyle(viewport).scrollPaddingBottom);
  if (Number.isNaN(reserve)) return false;
  const roomAbove = viewport.clientHeight - reserve;
  const { bottom, height } = control.getBoundingClientRect();
  return bottom > roomAbove && height <= roomAbove;
}

function liftTabbedControl(event: KeyboardEvent): void {
  const control = document.activeElement;
  if (event.key === 'Tab' && control && !control.closest('dialog') && reachesTabBarReserve(control)) control.scrollIntoView({ block: 'nearest' });
}
onMounted(() => {
  if (props.part === 'tabs') document.addEventListener('keyup', liftTabbedControl);
});
onBeforeUnmount(() => document.removeEventListener('keyup', liftTabbedControl));
</script>

<template>
  <header v-if="part === 'top'" ref="top" class="mobile-top">
    <BrandLink :to="HOME_SIGNED_IN" />
    <div class="end">
      <HistoryButtons class="top-history" />
      <SearchEntry mobile />
      <ThemeButton icon-only class="btn sm ghost icon-only" />
      <LangButton short class="btn sm ghost" />
      <NotificationPreview mobile />
      <RouterLink class="avatar" :to="{ name: 'settings' }" :aria-label="m.account">{{ initial }}</RouterLink>
    </div>
  </header>
  <template v-else>
    <nav v-glide class="tabbar" :aria-label="m.tabs" :style="{ '--tabs': PHONE_TABS.length + 1 }">
      <RouterLink v-for="item in PHONE_TABS" :key="item.route" :to="{ name: item.route }" active-class="" :aria-current="currentNav === item.route ? 'page' : undefined">
        <Icon :name="item.icon" /><span>{{ (item.tab ?? item.label)[locale.lang] }}</span>
      </RouterLink>
      <button
        type="button"
        data-test="more"
        :aria-current="inMore ? 'page' : undefined"
        aria-haspopup="dialog"
        aria-controls="more-sheet"
        :aria-expanded="moreOpen ? 'true' : 'false'"
        @click="openMore($event.currentTarget as HTMLButtonElement)"
      >
        <Icon name="more" /><span>{{ m.more }}</span>
      </button>
    </nav>
    <ModalDialog id="more-sheet" variant="drawer" :open="moreOpen" labelledby="more-title" :title="m.more" @close="moreOpen = false">
      <ul class="more-list">
        <li v-for="item in more" :key="item.route">
          <RouterLink :to="{ name: item.route }" active-class="" :aria-current="currentNav === item.route ? 'page' : undefined" :data-test="`more-${item.route}`" @click="moreOpen = false">
            <Icon :name="item.icon" /><span>{{ item.label[locale.lang] }}</span><UnreadBadge v-if="item.unreadBadge" />
          </RouterLink>
        </li>
        <li><button type="button" data-test="more-help" @click="openHelp"><Icon name="help" /><span>{{ helpWords.open }}</span></button></li>
      </ul>
    </ModalDialog>
  </template>
</template>

<style scoped>
.mobile-top, .tabbar { display: none; }
@media (max-width: 960px) {
  .mobile-top {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; row-gap: 12px;
    padding: calc(10px + var(--safe-top)) max(16px, var(--safe-right)) 10px max(16px, var(--safe-left));
    background: var(--surface); border-bottom: 1px solid var(--edge); position: sticky; top: 0; z-index: 30;
  }
  .mobile-top .end { display: flex; align-items: center; gap: 4px; margin-left: auto; }
  .top-history { gap: 0; }
  .top-history :deep(.btn.sm.icon-only) { width: 28px; }
  .avatar {
    width: 34px; height: 34px; border-radius: var(--r-pill); display: grid; place-items: center; flex: none;
    background: var(--surface-3); color: var(--ink); font-weight: 600; font-size: var(--fs-sm); text-decoration: none;
  }
  .tabbar {
    --glide-paint: var(--acc-bg);
    container-type: inline-size; display: grid; grid-template-columns: repeat(var(--tabs), auto); position: fixed; left: max(10px, var(--safe-left)); right: max(10px, var(--safe-right));
    bottom: var(--tabbar-offset); z-index: 50;
    background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg); padding: 6px;
  }
  .tabbar a, .tabbar button {
    display: grid; align-content: start; justify-items: center; gap: 2px; padding: 6px 4px; border: 0; border-radius: var(--r-sm); background: none; cursor: pointer;
    text-decoration: none; text-align: center; font: inherit; font-size: var(--fs-xs); font-weight: 600; line-height: 1.45; color: var(--ink-3);
    transition: color var(--dur-small) var(--ease-out);
  }
  .tabbar [aria-current='page'] { background: var(--acc-bg); color: var(--acc-ink); }
}
@media (max-width: 429px) {
  .tabbar { padding-inline: 4px; }
  .tabbar :is(a, button) { font-weight: 500; }
  .mobile-top :deep(.brand .name) { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); }
}
@container (max-width: 16.5rem) {
  .tabbar :not([aria-current='page']) > span { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
.more-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.more-list :is(a, button) { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px; border: 0; border-radius: var(--r-sm); background: none; text-align: left; text-decoration: none; cursor: pointer; color: var(--ink); font-weight: 600; line-height: var(--label-line); }
.more-list :is(a, button) .icon { color: var(--ink-3); }
.more-list a .badge { margin-left: auto; }
.more-list a[aria-current='page'] { background: var(--acc-bg); color: var(--acc-ink); }
.more-list a[aria-current='page'] .icon { color: inherit; }
</style>
