<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, useTemplateRef, watch, type ComponentPublicInstance } from 'vue';
import { onBeforeRouteLeave, RouterLink, useRouter } from 'vue-router';
import { newestOnly, useAsyncLoad } from '../async-load.js';
import { vEdgeFade } from '../components/edge-fade.js';
import { vGlide } from '../components/glide.js';
import EmptyState from '../components/EmptyState.vue';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { vBusy } from '../components/busy.js';
import { runThenFocus } from '../focus.js';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import { shake, slideHeight } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { fetchNotifications, type Notification } from './api.js';
import { INBOX_FILTERS, type NotificationFilterKey } from './inbox-filters.js';
import { age, dueLine, headline, NOTIFICATION_MESSAGES } from './messages.js';
import { KIND_ICONS, LINK_ICONS, LINK_ROUTES, opensElsewhere } from './present.js';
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
const list = useTemplateRef<ComponentPublicInstance>('list');
const sliding = new Set<string>();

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
const titleOf = (item: Notification) => headline(item, locale.lang);

function selectFilter(value: NotificationFilterKey): void {
  if (value === filter.value) return;
  olderRequests.drop();
  newerRequests.drop();
  sliding.clear();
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

async function slideRow(row: Element, done: () => void, share: (height: number) => [from: number, to: number]): Promise<void> {
  const item = row as HTMLElement;
  if (sliding.delete(item.dataset.id!)) await slideHeight(item, ...share(item.offsetHeight));
  done();
}
const unfold = (row: Element, done: () => void): void => void slideRow(row, done, (height) => [0, height]);
function foldAway(row: Element, done: () => void): void {
  (row as HTMLElement).inert = true;
  void slideRow(row, done, (height) => [height, 0]);
}

const articleOf = (item: Notification) => (list.value?.$el as HTMLElement | undefined)?.querySelector<HTMLElement>(`li:not([inert]) > [aria-labelledby="${titleId(item)}"]`);

async function focusItem(item: Notification): Promise<void> {
  await nextTick();
  const article = articleOf(item);
  (article?.querySelector<HTMLElement>('a') ?? article?.querySelector<HTMLElement>('h2') ?? filters.value?.querySelector<HTMLElement>('button[aria-pressed=true]'))?.focus();
}

async function readWithButton(item: Notification): Promise<void> {
  if (filter.value === 'unread') sliding.add(item.id);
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
    const arrived = page.notifications.filter((item) => !known.has(item.id));
    for (const { id } of arrived) sliding.add(id);
    items.value = [...arrived, ...items.value];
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
      <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
      <button v-if="status === 'loaded' && !inboxEmpty" class="btn action" type="button" :disabled="!anyUnread" v-busy="unread.markingAll" data-test="read-all" @click="readAll">
        <Icon name="check" size="sm" />{{ m.markAllRead }}
      </button>
    </header>

    <div v-if="!inboxEmpty" v-glide v-edge-fade ref="filters" class="seg inbox-filters" role="group" :aria-label="m.filter">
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
          <TransitionGroup v-else-if="visibleItems.length > 0" ref="list" tag="ul" class="card flush inbox-list" :aria-label="m.title" :css="false" @enter="unfold" @leave="foldAway">
            <li v-for="item in visibleItems" :key="item.id" :class="['note', { unread: unread.isUnread(item) }]" :data-id="item.id" data-test="notification">
              <article :aria-labelledby="titleId(item)">
                <span class="note-icon" aria-hidden="true"><Icon :name="KIND_ICONS[item.kind]" /></span>
                <h2 :id="titleId(item)" class="note-title" tabindex="-1">
                  <span v-if="unread.isUnread(item)" class="sr-only">{{ m.unread }}: </span>
                  <RouterLink v-if="item.links[0]" v-slot="{ href, navigate }" :to="LINK_ROUTES[item.links[0]]" custom>
                    <a :href="href" :data-test="`link-${item.links[0]}`" @click="follow($event, item, navigate)">{{ titleOf(item) }}</a>
                  </RouterLink>
                  <template v-else>{{ titleOf(item) }}</template>
                </h2>
                <p class="note-due">{{ dueLine(item, locale.lang) }}</p>
                <time class="note-time" :datetime="item.createdAt" :title="formatDateTime(item.createdAt, locale.lang)">{{ age(item.createdAt, locale.lang) }}</time>
                <div class="note-actions">
                  <RouterLink v-for="link in item.links.slice(1)" :key="link" v-slot="{ href, navigate }" :to="LINK_ROUTES[link]" custom>
                    <a :href="href" class="btn action sm" :data-test="`link-${link}`" @click="follow($event, item, navigate)"><Icon :name="LINK_ICONS[link]" size="sm" /><span class="link-label">{{ m.links[link] }}</span></a>
                  </RouterLink>
                  <button
                    v-if="unread.isUnread(item)"
                    class="btn sm ghost icon-only mark-read"
                    type="button"
                    :aria-label="m.markReadOf(titleOf(item))"
                    :title="m.markRead"
                    data-test="mark-read"
                    @click="readWithButton(item)"
                  ><Icon name="check" size="sm" /></button>
                </div>
              </article>
            </li>
          </TransitionGroup>
          <p v-if="olderStatus === 'failed'" class="callout bad" role="alert"><Icon name="alert" /><span>{{ m.olderFailed }}</span></p>
          <button v-if="nextBefore" class="btn inbox-older" type="button" v-busy="refreshing || olderStatus === 'loading'" data-test="older" @click="loadOlder">
            {{ m.older }}
          </button>
        </div>
      </LoadSwap>
    </div>
  </div>
</template>

<style scoped>
.inbox-content { display: grid; grid-template-columns: minmax(0, 1fr); }
.inbox-content .inbox-content { gap: 16px; }
.inbox-filters { justify-self: start; }
.inbox-list { list-style: none; margin: 0; overflow: hidden; display: grid; grid-template-columns: calc(36px + var(--inset)) minmax(0, 1fr) auto auto auto; column-gap: 16px; }
.inbox-list .note, .inbox-list article { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; }
.inbox-list .note { transition: background-color var(--dur-small) var(--ease-out); }
.inbox-list .note + .note { border-top: 1px solid var(--line); }
.inbox-list article {
  position: relative; row-gap: 2px; align-items: center; min-height: 64px; padding: 12px var(--inset);
}
.inbox-list .note.unread { background: color-mix(in oklab, var(--acc) 5%, var(--surface)); }
.note-icon { position: relative; display: grid; place-items: center; width: 36px; height: 36px; border-radius: var(--r-sm); background: var(--surface-3); color: var(--ink-2); }
.note-icon::after {
  content: ''; position: absolute; top: -4px; right: -4px; width: 12px; height: 12px; border: 2px solid var(--surface); border-radius: var(--r-pill); background: var(--info);
  opacity: 0; transform: scale(0); transition: opacity var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-out);
}
.note.unread .note-icon::after { opacity: 1; transform: none; transition-timing-function: var(--ease-out), var(--ease-spring); }
.note-title { font-size: var(--fs-body); font-weight: 600; line-height: var(--label-line); overflow-wrap: anywhere; }
.note:not(.unread) .note-title { color: var(--ink-2); }
.note-title a { text-decoration: none; }
.note-title a::after { content: ''; position: absolute; inset: 0; }
.note-title a:focus-visible { outline: none; }
.note-title a:focus-visible::after { outline: 2px solid var(--info); outline-offset: -3px; border-radius: var(--r-xs); }
.note-due, .note-time { line-height: var(--label-line); }
.note-due { font-size: var(--fs-md); color: var(--ink); }
.note-time { position: relative; font-size: var(--fs-sm); color: var(--ink-3); white-space: nowrap; }
.note-actions { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) 32px; gap: 8px; pointer-events: none; }
.note-actions > * { pointer-events: auto; }
.note-actions .btn:not(.mark-read) { justify-self: end; }
.note-actions .mark-read { grid-column: 2; }
.inbox-older { justify-self: center; }
.inbox-page h1:focus, .note-title:focus { outline: none; }
@media (forced-colors: active) {
  .note.unread .note-icon::after { background: CanvasText; }
}
@media (hover: hover) { .inbox-list .note:has(.note-title a):hover { background: var(--surface-2); } }
@media (max-width: 760px) {
  .inbox-list { grid-template-columns: calc(36px + var(--inset)) minmax(0, 1fr) auto auto; column-gap: 12px; }
  .inbox-list article { min-height: 72px; }
  .inbox-filters { max-width: 100%; flex-wrap: nowrap; overflow-x: auto; }
  .inbox-filters button { flex: none; }
  .note-icon, .note-actions { grid-row: 1 / span 2; }
  .note-title { grid-column: 2 / span 2; grid-row: 1; }
  .note-due { grid-column: 2; grid-row: 2; font-size: var(--fs-sm); }
  .note-time { grid-column: 3; grid-row: 2; }
  .note-due:empty + .note-time { grid-column: 2; }
  article:not(:has(.note-actions > *)) .note-title { grid-column: 2 / -1; }
  .note-actions { grid-column: 4; grid-template-columns: auto 32px; gap: 4px; }
  .note-actions .btn:not(.mark-read) { width: var(--control-row); }
  .link-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}
</style>
