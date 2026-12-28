<script setup lang="ts">
import { nextTick, onScopeDispose, ref, shallowRef, useId, useTemplateRef, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { newestOnly, reportFailure } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { vBusy } from '../components/busy.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { fetchNotifications, type Notification } from './api.js';
import { age, dueLine, headline, NOTIFICATION_MESSAGES } from './messages.js';
import { KIND_ICONS, LINK_ROUTES, opensElsewhere } from './present.js';
import { asRead, useUnread } from './store.js';
import UnreadBadge from './UnreadBadge.vue';

defineProps<{ mobile?: boolean; compact?: boolean }>();

const RECENT_LIMIT = 5;
const SKELETON_ROWS = 3;
const id = useId();
const { currentRoute } = useRouter();
const locale = useLocale();
const m = useMessages(NOTIFICATION_MESSAGES);
const unread = useUnread();
const panel = useTemplateRef<HTMLElement>('panel');
const heading = useTemplateRef<HTMLHeadingElement>('heading');
const open = ref(false);
const status = ref<'loading' | 'loaded' | 'failed'>('loading');
const items = shallowRef<Notification[]>([]);
const requests = newestOnly();
const linkClicks = newestOnly();
onScopeDispose(linkClicks.drop);
const retry = runThenFocus(load, heading);

const destination = (item: Notification) => (item.links[0] ? LINK_ROUTES[item.links[0]] : { name: 'notifications' });

async function load(): Promise<void> {
  const isNewest = requests.start();
  if (status.value === 'failed') status.value = 'loading';
  try {
    const result = await fetchNotifications(RECENT_LIMIT);
    if (!isNewest()) return;
    items.value = result.notifications;
    status.value = 'loaded';
  } catch (error) {
    if (isNewest() && reportFailure('Loading recent notifications', error)) status.value = 'failed';
  }
}

function toggle(event: Event): void {
  open.value = (event as ToggleEvent).newState === 'open';
  if (open.value) {
    void load();
  } else {
    requests.drop();
    linkClicks.drop();
  }
}

function dismiss(): void {
  if (open.value) panel.value?.hidePopover();
}

watch(() => currentRoute.value.fullPath, dismiss);
const auth = useAuth();
watch(() => auth.user?.id, () => {
  requests.drop();
  items.value = [];
  status.value = 'loading';
});
watch(() => unread.allRead, () => {
  items.value = asRead(items.value);
  if (open.value && (status.value === 'loading' || unread.count > 0)) void load();
});

async function readAll(): Promise<void> {
  const saved = unread.readAll();
  await nextTick();
  if (open.value) heading.value?.focus();
  await saved;
}

async function follow(event: MouseEvent, item: Notification, navigate: () => Promise<unknown>): Promise<void> {
  if (opensElsewhere(event)) {
    if (unread.isUnread(item) && await unread.readOne(item.id)) await unread.refresh();
    return;
  }
  event.preventDefault();
  const origin = currentRoute.value;
  const isNewest = linkClicks.start();
  if (item.readAt === null && await unread.readOne(item.id)) void unread.refresh();
  if (!isNewest() || currentRoute.value !== origin) return;
  dismiss();
  await navigate();
}
</script>

<template>
  <button
    type="button"
    :class="mobile ? 'btn sm ghost icon-only bell' : 'side-toggle bell'"
    :popovertarget="id"
    aria-haspopup="dialog"
    :aria-controls="id"
    :aria-expanded="open"
    :aria-label="mobile ? m.bell(unread.count) : undefined"
    :title="compact ? m.title : undefined"
    data-test="bell"
  >
    <span :class="{ ico: !mobile }"><Icon name="bell" :size="mobile ? 'sm' : undefined" /></span>
    <span v-if="!mobile" class="tx">{{ m.title }}</span>
    <UnreadBadge :aria-hidden="mobile ? 'true' : undefined" />
  </button>

  <StatusRegion class="sr-only">
    <span v-if="open && status === 'loading'">{{ m.loading }}</span>
  </StatusRegion>

  <section
    :id="id"
    ref="panel"
    popover="auto"
    :class="['notification-preview', { 'preview-mobile': mobile }]"
    role="dialog"
    :aria-labelledby="`${id}-title`"
    @beforetoggle="toggle"
  >
    <header class="preview-head">
      <h2 :id="`${id}-title`" ref="heading" tabindex="-1" autofocus>{{ m.recent }}</h2>
      <button
        v-if="status === 'loaded' && (unread.count > 0 || items.some(unread.isUnread))"
        class="btn action sm"
        type="button"
        v-busy="unread.markingAll"
        @click="readAll"
      >{{ m.markAllRead }}</button>
    </header>
    <LoadSwap class="preview-content" :status="status" :failed-text="m.loadFailed" loading-text="" @retry="retry">
      <template #skeleton><div class="preview-skeleton"><Skeleton shape="row" :count="SKELETON_ROWS" /></div></template>
      <EmptyState v-if="items.length === 0" icon="bell" :title="m.empty" />
      <ul v-else class="preview-list">
        <li v-for="item in items" :key="item.id">
          <RouterLink :to="destination(item)" custom v-slot="{ href, navigate }">
            <a :href="href" :class="{ unread: unread.isUnread(item) }" @click="follow($event, item, navigate)" @auxclick.middle="follow($event, item, navigate)">
              <span class="preview-icon"><Icon :name="KIND_ICONS[item.kind]" size="sm" /></span>
              <span class="preview-detail">
                <strong><span v-if="unread.isUnread(item)" class="sr-only">{{ m.unread }}: </span>{{ headline(item, locale.lang) }}</strong>
                <span class="preview-due">{{ dueLine(item, locale.lang) }}</span>
                <time :datetime="item.createdAt">{{ age(item.createdAt, locale.lang) }}</time>
              </span>
            </a>
          </RouterLink>
        </li>
      </ul>
    </LoadSwap>
    <RouterLink v-if="status !== 'loaded' || items.length > 0" class="preview-all" :to="{ name: 'notifications' }" @click="dismiss">{{ m.viewAll }}<Icon name="right" size="sm" /></RouterLink>
  </section>
</template>

<style scoped>
.bell { position: relative; }
.bell .badge { margin-left: auto; }
.bell.icon-only .badge {
  position: absolute; top: -4px; right: -4px; min-width: 16px; height: 16px; padding: 0 4px; font-size: var(--fs-xs);
}
.side-mini .bell:not(.icon-only) .badge {
  position: absolute; top: 2px; right: 2px; min-width: 16px; height: 16px; padding: 0 4px; font-size: var(--fs-xs);
}
.notification-preview {
  position: fixed; margin: 0; inset: auto auto 16px calc(var(--side) + 8px); width: min(360px, calc(100vw - var(--side) - 24px));
  max-height: calc(100dvh - 32px); overflow: auto; padding: 0; border: 1px solid var(--edge);
  background: var(--surface); color: var(--ink); border-radius: var(--r); box-shadow: var(--shadow-lg);
  opacity: 0; transform: scale(0.95); transform-origin: bottom left;
  transition:
    opacity var(--dur-press) var(--ease-out), transform var(--dur-press) var(--ease-spring),
    display var(--dur-press) allow-discrete, overlay var(--dur-press) allow-discrete;
}
.notification-preview:popover-open { opacity: 1; transform: none; transition-duration: var(--dur-small); }
@starting-style {
  .notification-preview:popover-open { opacity: 0; transform: scale(0.95); }
}
.preview-mobile {
  transform-origin: top right;
  inset: calc(var(--topbar-height, 55px) + 8px) 10px auto auto;
  width: min(360px, calc(100vw - 20px)); max-height: calc(100dvh - var(--topbar-height, 55px) - 18px);
}
@media (max-width: 960px) { .notification-preview:not(.preview-mobile) { display: none; } }
@media (min-width: 961px) { .preview-mobile { display: none; } }
.preview-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; justify-content: space-between; min-height: 56px; padding: 12px 16px; }
.preview-head h2 { margin: 0; font-size: var(--fs-lg); }
.preview-head h2:focus { outline: none; }
.preview-content:has(> .load-failed) { padding: 0 16px 12px; }
.preview-skeleton { padding: 0 16px 12px; }
.preview-icon { position: relative; display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--r-xs); background: var(--surface-3); color: var(--ink-2); }
.preview-list { list-style: none; margin: 0; padding: 0; }
.preview-list a {
  display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 12px; min-height: 64px; padding: 10px 16px;
  color: var(--ink); text-decoration: none; border-top: 1px solid var(--line);
}
.preview-list a.unread { background: color-mix(in oklab, var(--acc) 6%, var(--surface)); }
.preview-list a.unread .preview-icon::after {
  content: ''; position: absolute; top: -4px; right: -4px; width: 10px; height: 10px; border: 2px solid var(--surface); border-radius: var(--r-pill); background: var(--info);
}
.preview-detail { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 12px; font-size: var(--fs-sm); overflow-wrap: anywhere; }
.preview-detail strong { grid-column: 1 / -1; font-weight: 600; font-size: var(--fs-md); line-height: var(--label-line); }
.preview-due { color: var(--ink-2); }
.preview-detail time { color: var(--ink-3); }
.preview-all {
  display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px;
  color: var(--ink); font-weight: 600; text-decoration: none; border-top: 1px solid var(--line);
}
@media (hover: hover) { .preview-list a:hover, .preview-all:hover { background: var(--surface-2); } }
.preview-list a:focus-visible, .preview-all:focus-visible { outline-offset: -3px; }
</style>
