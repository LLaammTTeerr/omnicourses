<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch } from 'vue';
import { onBeforeRouteLeave, RouterLink, useRouter } from 'vue-router';
import { newestOnly, useAsyncLoad } from '../async-load.js';
import EmptyState from '../components/EmptyState.vue';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { runThenFocus } from '../focus.js';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { fetchNotifications, type Notification } from './api.js';
import { INBOX_FILTERS, type NotificationFilterKey } from './inbox-filters.js';
import { eventLine, NOTIFICATION_MESSAGES } from './messages.js';
import { KIND_ICONS, LINK_ROUTES, opensElsewhere } from './present.js';
import { asRead, useUnread } from './store.js';

const PAGE_SIZE = 50;
const SKELETON_ROWS = 4;
const locale = useLocale();
const m = useMessages(NOTIFICATION_MESSAGES);
const unread = useUnread();
const { currentRoute } = useRouter();
const linkClicks = newestOnly();
onScopeDispose(linkClicks.drop);
onBeforeRouteLeave(linkClicks.drop);
usePageTitle(() => m.value.title);

const filter = ref<NotificationFilterKey>('all');
const { status, refreshing, data, error, reload } = useAsyncLoad('the notifications', () => fetchNotifications(PAGE_SIZE, null, INBOX_FILTERS[filter.value]), filter);
const newerRequests = newestOnly();
const olderRequests = newestOnly();
const items = ref<Notification[]>([]);
const nextBefore = ref<string | null>(null);
const olderStatus = ref<'idle' | 'loading' | 'failed'>('idle');
const filters = useTemplateRef<HTMLDivElement>('filters');
const heading = useTemplateRef<HTMLHeadingElement>('heading');
const list = useTemplateRef<HTMLUListElement>('list');

const retry = runThenFocus(reload, heading);

watch(data, (list) => {
  items.value = list?.notifications ?? [];
  nextBefore.value = list?.nextBefore ?? null;
  olderStatus.value = 'idle';
});

const unreadShown = computed(() => items.value.filter(unread.isUnread).length);
const visibleItems = computed(() => (filter.value === 'unread' ? items.value.filter(unread.isUnread) : items.value));
const answered = computed(() => status.value === 'loaded' && !refreshing.value && !error.value);
const anyUnread = computed(() => unreadShown.value > 0 || unread.count > 0);
const inboxEmpty = computed(() => answered.value && filter.value === 'all' && visibleItems.value.length === 0);
const titleId = (item: Notification) => `notification-${item.id}`;
const detail = (item: Notification) => (item.event ? eventLine(item.event, locale.lang) : m.value.transcriptDetail);

function selectFilter(value: NotificationFilterKey): void {
  if (value === filter.value) return;
  olderRequests.drop();
  newerRequests.drop();
  filter.value = value;
}

watch(() => unread.allRead, () => {
  olderRequests.drop();
  newerRequests.drop();
  if (status.value === 'loading' || refreshing.value || unread.count > 0) {
    void reload();
    return;
  }
  olderStatus.value = 'idle';
  items.value = asRead(items.value);
  if (filter.value === 'unread' && unread.count === 0) nextBefore.value = null;
});

const readOne = (item: Notification) => item.readAt !== null || unread.readOne(item.id);

async function readAndCount(item: Notification): Promise<boolean> {
  const read = await readOne(item);
  if (read) await unread.refresh();
  return read;
}

const articleOf = (item: Notification) => list.value?.querySelector<HTMLElement>(`[aria-labelledby="${titleId(item)}"]`);

async function focusItem(item: Notification): Promise<void> {
  await nextTick();
  const article = articleOf(item);
  (article?.querySelector<HTMLElement>('a') ?? article?.querySelector<HTMLElement>('h2') ?? filters.value?.querySelector<HTMLElement>('button[aria-pressed=true]'))?.focus();
}

async function readWithButton(item: Notification): Promise<void> {
  const saved = readAndCount(item);
  await focusItem(item);
  if (await saved) return;
  await nextTick();
  shake(articleOf(item));
}

async function follow(event: MouseEvent, item: Notification, navigate: () => Promise<unknown>): Promise<void> {
  if (opensElsewhere(event)) {
    void readAndCount(item);
    return;
  }
  event.preventDefault();
  const origin = currentRoute.value;
  const isNewest = linkClicks.start();
  const read = await readOne(item);
  if (isNewest() && currentRoute.value === origin) await navigate();
  else if (read) void unread.refresh();
}

async function readAll(): Promise<void> {
  const saved = unread.readAll();
  await nextTick();
  heading.value?.focus();
  await saved;
}

async function addNewer(): Promise<void> {
  const isNewest = newerRequests.start();
  try {
    const page = await fetchNotifications(PAGE_SIZE, null, INBOX_FILTERS[filter.value]);
    if (!isNewest()) return;
    const known = new Set(items.value.map((item) => item.id));
    items.value = [...page.notifications.filter((item) => !known.has(item.id)), ...items.value];
  } catch (e) {
    console.error('Loading new notifications failed:', e);
  }
}

watch(
  () => unread.count,
  (now, before) => {
    if (status.value === 'loaded' && !refreshing.value && now > before && (filter.value !== 'all' || now > unreadShown.value)) void addNewer();
  },
);

async function loadOlder(): Promise<void> {
  if (!nextBefore.value || refreshing.value || olderStatus.value === 'loading') return;
  const isNewest = olderRequests.start();
  olderStatus.value = 'loading';
  try {
    const page = await fetchNotifications(PAGE_SIZE, nextBefore.value, INBOX_FILTERS[filter.value]);
    if (!isNewest()) return;
    items.value = [...items.value, ...page.notifications];
    nextBefore.value = page.nextBefore;
    olderStatus.value = 'idle';
    const first = page.notifications[0];
    if (!nextBefore.value && first) await focusItem(first);
  } catch (e) {
    if (!isNewest()) return;
    console.error('Loading older notifications failed:', e);
    olderStatus.value = 'failed';
  }
}
</script>

<template>
  <div class="page inbox-page">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
        <p v-if="status === 'loaded' && !inboxEmpty" data-test="subtitle">{{ m.subtitle(unread.count) }}</p>
      </div>
      <button v-if="status === 'loaded' && !inboxEmpty" class="btn" type="button" :disabled="unread.markingAll || !anyUnread" data-test="read-all" @click="readAll">
        <Icon name="check" />{{ m.markAllRead }}
      </button>
    </header>

    <div v-if="!inboxEmpty" ref="filters" class="seg inbox-filters" role="group" :aria-label="m.filter">
      <button
        v-for="(_, key) in INBOX_FILTERS"
        :key="key"
        type="button"
        :aria-pressed="filter === key"
        :data-test="`filter-${key}`"
        @click="selectFilter(key)"
      >{{ m.filters[key] }}</button>
    </div>

    <LoadFailed v-if="status === 'loaded' && error" :text="m.loadFailed" @retry="retry" />
    <div class="inbox-content">
      <StatusRegion>
        <div v-if="answered && filter !== 'all' && visibleItems.length === 0" class="card" data-test="filter-empty"><EmptyState icon="bell" :title="m.filterEmpty" /></div>
      </StatusRegion>
      <LoadSwap :status="status" :failed-text="m.loadFailed" :loading-text="m.loading" @retry="retry">
        <template #skeleton><div class="card"><Skeleton shape="row" :count="SKELETON_ROWS" /></div></template>
        <div class="inbox-content">
          <div v-if="inboxEmpty" class="card" data-test="empty"><EmptyState icon="bell" as="h2" :title="m.empty" /></div>
          <ul v-else-if="visibleItems.length > 0" ref="list" class="card flush inbox-list" :aria-label="m.title">
            <li v-for="item in visibleItems" :key="item.id" :class="['note', { unread: unread.isUnread(item) }]" data-test="notification">
              <article :aria-labelledby="titleId(item)">
                <span class="note-icon" aria-hidden="true"><Icon :name="KIND_ICONS[item.kind]" /></span>
                <div class="note-body">
                  <h2 :id="titleId(item)" class="note-title" tabindex="-1">
                    <span v-if="unread.isUnread(item)" class="sr-only">{{ m.unread }}: </span>{{ m.kinds[item.kind] }}
                  </h2>
                  <p class="note-detail">{{ detail(item) }}</p>
                  <div v-if="item.links.length || unread.isUnread(item)" class="note-actions">
                    <RouterLink v-for="link in item.links" :key="link" v-slot="{ href, navigate }" :to="LINK_ROUTES[link]" custom>
                      <a :href="href" class="btn sm" :data-test="`link-${link}`" @click="follow($event, item, navigate)">{{ m.links[link] }}</a>
                    </RouterLink>
                    <button
                      v-if="unread.isUnread(item)"
                      class="btn sm ghost"
                      type="button"
                      :aria-label="m.markReadOf(m.kinds[item.kind])"
                      data-test="mark-read"
                      @click="readWithButton(item)"
                    >
                      <Icon name="check" size="sm" />{{ m.markRead }}
                    </button>
                  </div>
                </div>
                <time class="note-time" :datetime="item.createdAt">{{ formatDateTime(item.createdAt, locale.lang) }}</time>
              </article>
            </li>
          </ul>
          <p v-if="olderStatus === 'failed'" class="callout bad" role="alert"><Icon name="alert" /><span>{{ m.olderFailed }}</span></p>
          <button v-if="nextBefore" class="btn inbox-older" type="button" :disabled="refreshing || olderStatus === 'loading'" data-test="older" @click="loadOlder">
            {{ m.older }}
          </button>
        </div>
      </LoadSwap>
    </div>
  </div>
</template>

<style scoped>
.inbox-page > * { max-width: 860px; }
.inbox-content { display: grid; grid-template-columns: minmax(0, 1fr); }
.inbox-content .inbox-content { gap: 16px; }
.inbox-filters { justify-self: start; max-width: 100%; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
.inbox-filters button { flex: none; white-space: nowrap; }
.inbox-list { list-style: none; margin: 0; overflow: hidden; }
.inbox-list .note { transition: background-color var(--dur-small) var(--ease-out); }
.inbox-list .note + .note { border-top: 1px solid var(--line); }
.inbox-list article { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px 16px; padding: 16px 22px; align-items: start; }
.inbox-list .note.unread { background: color-mix(in oklab, var(--acc) 5%, var(--surface)); }
.inbox-list .note.unread .note-title::before {
  content: ''; display: inline-block; width: 8px; height: 8px; border-radius: var(--r-pill); background: var(--acc); margin-right: 8px; vertical-align: middle;
}
.note-icon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--r-sm); background: var(--surface-3); color: var(--ink-2); }
.note-title { font-size: var(--fs-body); font-weight: 600; margin: 0; }
.note:not(.unread) .note-title { font-weight: 500; }
.note .note-detail { margin: 4px 0 0; color: var(--ink-2); font-size: var(--fs-md); }
.note-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.note-time { font-size: var(--fs-sm); color: var(--ink-3); white-space: nowrap; }
.inbox-older { justify-self: center; }
.inbox-page h1:focus, .note-title:focus { outline: none; }
@media (forced-colors: active) {
  .inbox-list .note.unread .note-title::before { background: CanvasText; }
}
@media (max-width: 620px) {
  .inbox-list article { grid-template-columns: auto minmax(0, 1fr); padding: 16px; }
  .note-time { grid-column: 2; grid-row: 1; justify-self: end; align-self: center; }
  .note-body { grid-column: 1 / -1; grid-row: 2; }
}
</style>
