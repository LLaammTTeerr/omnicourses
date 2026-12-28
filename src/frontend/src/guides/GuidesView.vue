<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue';
import { runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import ExternalLink from '../components/ExternalLink.vue';
import { isSafeLink } from '../components/external-link.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { LANGUAGES, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { fetchGuides, GUIDE_GROUPS, type GuideGroup, type GuideLang, type GuidePortal } from './api.js';
import { GUIDE_MESSAGES } from './messages.js';
import { pickText } from './pick-text.js';
import GuideGroupIcon from './GuideGroupIcon.vue';
import { BOARD_GUIDE_ID, BOARD_ICON, GUIDE_GROUP_ICONS } from './present.js';
import { matches } from './search.js';

const SKELETON_GUIDES = 6;
const FEATURED_GUIDE_ID = 'register-courses';
const BOARD_PORTALS_NAMED = 2;
const SCROLL_ROUNDING = 1;

const locale = useLocale();
const m = useMessages(GUIDE_MESSAGES);

const { status, data: guides, reload } = useAsyncLoad('the guides', fetchGuides);
const heading = ref<HTMLHeadingElement | null>(null);

const retry = runThenFocus(reload, heading);
const query = ref('');
const portalAddressId = useId();

const portalDirectory = computed(() => {
  const byUrl = new Map<string, { portal: GuidePortal; lang: GuideLang }>();
  for (const guide of guides.value ?? []) {
    const picked = pickText(guide.texts, locale.lang);
    if (!picked || picked.text.outOfDate) continue;

    const { portal } = picked.text;
    if (!/^https:\/\//i.test(portal.url) || !isSafeLink(portal.url) || !URL.canParse(portal.url)) continue;

    const key = new URL(portal.url).href;
    const previous = byUrl.get(key);
    if (!previous || (!picked.fallback && previous.lang !== locale.lang)) {
      byUrl.set(key, { portal: { ...portal, url: key }, lang: picked.lang });
    }
  }
  return [...byUrl.values()];
});

const task = ref<GuideGroup | null>(null);
watch(query, (typed) => {
  if (typed.trim()) task.value = null;
});

const shown = computed(() => {
  const collator = new Intl.Collator(LANGUAGES[locale.lang].tag);
  return (guides.value ?? [])
    .flatMap((guide) => {
      const picked = pickText(guide.texts, locale.lang);
      return picked && (!task.value || guide.group === task.value) && matches(guide, query.value, picked.text) ? [{ guide, ...picked }] : [];
    })
    .sort((a, b) => GUIDE_GROUPS.indexOf(a.guide.group) - GUIDE_GROUPS.indexOf(b.guide.group) || collator.compare(a.text.title, b.text.title));
});

const browsingAll = computed(() => !query.value.trim() && !task.value);
const pinned = (id: string) => (browsingAll.value ? shown.value.find(({ guide }) => guide.id === id) : undefined);
const featured = computed(() => pinned(FEATURED_GUIDE_ID));
const board = computed(() => pinned(BOARD_GUIDE_ID));
const cards = computed(() => shown.value.filter((entry) => entry !== featured.value && entry !== board.value));
const pairsUp = computed(() => cards.value.length === 1 && Boolean(featured.value) !== Boolean(board.value));
const linkable = (portal: GuidePortal, outOfDate: boolean) => !outOfDate && /^https:\/\//i.test(portal.url) && isSafeLink(portal.url);

const groupsWithGuides = computed(() => GUIDE_GROUPS.filter((group) => guides.value?.some((g) => g.group === group)));

const taskRow = ref<HTMLElement | null>(null);
const more = ref({ left: false, right: false });
function measureTaskRow(): void {
  const row = taskRow.value;
  if (!row) return;
  const hidden = row.scrollWidth - row.clientWidth;
  more.value = { left: row.scrollLeft > SCROLL_ROUNDING, right: hidden - row.scrollLeft > SCROLL_ROUNDING };
}
watch([taskRow, () => locale.lang], ([row], _previous, onCleanup) => {
  if (!row || typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(measureTaskRow);
  observer.observe(row);
  for (const button of row.children) observer.observe(button);
  onCleanup(() => observer.disconnect());
}, { flush: 'post' });

const taskId = (group: GuideGroup) => `task-${group}`;

function revealSearch(event: FocusEvent): void {
  const input = event.currentTarget as HTMLInputElement;
  requestAnimationFrame(() => {
    const topReserve = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    if (document.activeElement === input && input.getBoundingClientRect().top < topReserve) {
      input.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
  });
}

async function browse(group: GuideGroup | null): Promise<void> {
  query.value = '';
  task.value = group;
  if (!group) return;
  await nextTick();
  document.getElementById(taskId(group))?.focus();
}

usePageTitle(() => m.value.listTitle);
</script>

<template>
  <section class="page guides" :aria-busy="status === 'loading'">
    <header class="finder">
      <h1 ref="heading" tabindex="-1">{{ m.listTitle }}</h1>
      <div class="search-field">
        <label class="sr-only" for="guide-search">{{ m.searchLabel }}</label>
        <Icon name="search" />
        <input
          id="guide-search"
          v-model="query"
          class="input"
          type="search"
          :placeholder="m.searchLabel"
          autocomplete="off"
          aria-controls="guide-results"
          @focus="revealSearch"
        />
      </div>
      <div v-if="groupsWithGuides.length" ref="taskRow" class="tasks" :class="{ 'more-left': more.left, 'more-right': more.right }" role="group" :aria-label="m.tasks" data-test="tasks" @scroll.passive="measureTaskRow">
        <button class="task" type="button" :aria-pressed="task === null" @click="browse(null)">{{ m.allTasks }}</button>
        <button v-for="group in groupsWithGuides" :id="taskId(group)" :key="group" class="task" type="button" :aria-pressed="task === group" @click="browse(group)">
          <Icon :name="GUIDE_GROUP_ICONS[group]" size="sm" />{{ m.groups[group] }}
        </button>
      </div>
    </header>

    <div id="guide-results">
      <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
        <template #skeleton><div class="grid"><Skeleton v-for="card in SKELETON_GUIDES" :key="card" shape="block" height="168px" /></div></template>
        <div v-if="guides?.length === 0" class="card"><EmptyState icon="book" as="h2" :title="m.noGuides" /></div>
        <div v-else-if="shown.length" class="shelf" :class="{ pair: pairsUp }">
          <div v-if="featured || board" class="top">
            <article v-if="featured" class="featured" :data-test="`guide-${featured.guide.id}`">
              <p class="featured-group"><Icon :name="GUIDE_GROUP_ICONS[featured.guide.group]" size="sm" />{{ m.groups[featured.guide.group] }}</p>
              <h2><RouterLink data-test="title" :to="{ name: 'guide', params: { id: featured.guide.id } }" :lang="featured.lang">{{ featured.text.title }}</RouterLink></h2>
              <p v-if="featured.text.outOfDate || featured.fallback" class="chips">
                <span v-if="featured.text.outOfDate" class="chip warn"><Icon name="alert" size="sm" />{{ m.outOfDateChip }}</span>
                <span v-if="featured.fallback" class="chip"><Icon name="globe" size="sm" />{{ m.onlyOtherLanguage }}</span>
              </p>
              <div class="featured-actions">
                <span class="featured-read" aria-hidden="true">{{ m.readGuide }}</span>
                <ExternalLink v-if="linkable(featured.text.portal, featured.text.outOfDate)" class="featured-open" :href="featured.text.portal.url">
                  <span :lang="featured.lang">{{ featured.text.portal.name }}</span><Icon name="external" size="sm" />
                </ExternalLink>
              </div>
            </article>
            <article v-if="board" class="tile board" :data-test="`guide-${board.guide.id}`">
              <GuideGroupIcon :group="board.guide.group" :icon="BOARD_ICON" />
              <h2><RouterLink class="title" data-test="title" :to="{ name: 'guide', params: { id: board.guide.id } }" :lang="board.lang">{{ board.text.title }}</RouterLink></h2>
              <p class="chips">
                <span v-for="{ portal, lang } in portalDirectory.slice(0, BOARD_PORTALS_NAMED)" :key="portal.url" class="chip" :lang="lang">{{ portal.name }}</span>
                <span v-if="portalDirectory.length > BOARD_PORTALS_NAMED" class="chip">+{{ portalDirectory.length - BOARD_PORTALS_NAMED }}</span>
                <span v-if="board.text.outOfDate" class="chip warn"><Icon name="alert" size="sm" />{{ m.outOfDateChip }}</span>
                <span v-if="board.fallback" class="chip"><Icon name="globe" size="sm" />{{ m.onlyOtherLanguage }}</span>
              </p>
              <Icon name="chev" size="sm" class="go" />
            </article>
          </div>
          <ul v-if="cards.length" class="grid">
            <li v-for="entry in cards" :key="entry.guide.id" class="tile" :data-test="`guide-${entry.guide.id}`">
              <div class="tile-head">
                <GuideGroupIcon :group="entry.guide.group" />
                <p v-if="entry.text.outOfDate || entry.fallback" class="chips">
                  <span v-if="entry.text.outOfDate" class="chip warn"><Icon name="alert" size="sm" />{{ m.outOfDateChip }}</span>
                  <span v-if="entry.fallback" class="chip"><Icon name="globe" size="sm" />{{ m.onlyOtherLanguage }}</span>
                </p>
              </div>
              <h2><RouterLink class="title" data-test="title" :to="{ name: 'guide', params: { id: entry.guide.id } }" :lang="entry.lang">{{ entry.text.title }}</RouterLink></h2>
              <div class="tile-foot">
                <p class="group-name">{{ m.groups[entry.guide.group] }}</p>
                <ExternalLink v-if="linkable(entry.text.portal, entry.text.outOfDate)" class="link open" :href="entry.text.portal.url">
                  <span :lang="entry.lang">{{ entry.text.portal.name }}</span><Icon name="external" size="sm" />
                </ExternalLink>
                <p v-else class="meta" :lang="entry.lang">{{ entry.text.portal.name }}</p>
              </div>
            </li>
          </ul>
        </div>
      </LoadSwap>
      <StatusRegion>
        <div v-if="guides?.length && shown.length === 0" class="none" data-test="no-match">
          <EmptyState icon="search" :title="m.noMatch">
            <ul class="group-buttons">
              <li v-for="group in groupsWithGuides" :key="group">
                <button class="btn sm" type="button" @click="browse(group)">{{ m.groups[group] }}</button>
              </li>
            </ul>
          </EmptyState>
        </div>
      </StatusRegion>
    </div>

    <section v-if="portalDirectory.length" id="school-portal-directory" aria-labelledby="school-portal-heading">
      <h2 id="school-portal-heading">{{ m.board }}</h2>
      <ul class="grid directory">
        <li v-for="({ portal, lang }, index) in portalDirectory" :key="portal.url" class="tile">
          <ExternalLink class="title" :href="portal.url" :aria-describedby="`${portalAddressId}-${index}`">
            <span :lang="lang">{{ portal.name }}</span>
          </ExternalLink>
          <Icon name="external" size="sm" class="go" />
          <span :id="`${portalAddressId}-${index}`" class="portal-address">{{ portal.url.replace(/^https:\/\//i, '') }}</span>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.guides { max-width: 1020px; gap: 24px; }
.finder, .tile, .featured { min-width: 0; }
.finder { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.finder .search-field > .icon { left: 18px; color: var(--ink-2); }
.finder .input:not(:focus) { border-color: var(--edge-strong); }
.finder .input { min-height: 56px; padding: 8px 18px 8px 50px; border-radius: var(--r); background: var(--surface-2); font-size: var(--fs-lg); font-weight: 500; }
.tasks { display: flex; gap: 6px; margin: -4px; padding: 4px; overflow-x: auto; scroll-padding-inline: 56px; scrollbar-width: none; }
.tasks.more-left { --fade-left: 56px; }
.tasks.more-right { --fade-right: 56px; }
.tasks:is(.more-left, .more-right) { mask-image: linear-gradient(90deg, transparent, #000 var(--fade-left, 0px), #000 calc(100% - var(--fade-right, 0px)), transparent); }
.task {
  flex: none; display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 14px; border: 1px solid var(--edge-strong); border-radius: var(--r-sm); background: none;
  color: var(--ink-2); font-size: var(--fs-md); font-weight: 600; line-height: var(--label-line); white-space: nowrap; cursor: pointer; transition: background-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out);
}
.task[aria-pressed='true'] { border-color: var(--ink); background: var(--ink); color: var(--surface); }
#guide-results { min-width: 0; }
.shelf { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
.top { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.grid, .group-buttons { list-style: none; margin: 0; padding: 0; }
.grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.featured { position: relative; display: flex; flex-direction: column; gap: 6px; padding: 24px; border-radius: var(--r-lg); background: var(--acc-bg); color: var(--acc-ink); }
.featured-group { display: flex; align-items: center; gap: 6px; font-size: var(--fs-sm); font-weight: 600; }
.featured h2 { font-size: var(--fs-3xl); font-weight: 700; line-height: 1.14; letter-spacing: -0.022em; text-wrap: balance; }
.featured h2 a { color: inherit; text-decoration: none; }
.featured h2 a::after { content: ''; position: absolute; inset: 0; border-radius: var(--r-lg); }
.featured h2 a:focus-visible { outline: none; }
.featured h2 a:focus-visible::after { outline: 2px solid var(--info); outline-offset: 3px; }
.featured-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; padding-top: 14px; }
.featured-read, .featured-open { display: inline-flex; align-items: center; gap: 7px; min-height: 44px; min-width: 0; padding: 8px 16px; border-radius: var(--r-sm); font-size: var(--fs-md); font-weight: 600; line-height: 1.3; }
.featured-read { background: var(--acc-ink); color: var(--acc-bg); }
.featured-open { position: relative; z-index: 1; border: 1.5px solid currentColor; text-decoration: none; }
.featured-open:focus-visible { outline-color: var(--acc-ink); border-radius: var(--r-sm); }
.tile {
  position: relative; display: flex; flex-direction: column; gap: 12px; padding: 18px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface);
  transition: border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.tile-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
.tile h2 { flex: 1; font-size: var(--fs-lg); line-height: 1.3; }
.title { color: var(--ink); font-weight: 600; text-decoration: none; }
.title::after { content: ''; position: absolute; inset: 0; border-radius: var(--r); }
.title:focus-visible { outline: none; }
.title:focus-visible::after { outline: 2px solid var(--info); outline-offset: 2px; }
.tile-foot { display: grid; justify-items: start; gap: 2px; }
.group-name { color: var(--ink-3); font-size: var(--fs-xs); }
.meta { min-height: 24px; color: var(--ink-2); font-size: var(--fs-sm); }
.open { position: relative; z-index: 1; display: inline-flex; align-items: center; align-self: flex-start; gap: 5px; min-height: 24px; font-size: var(--fs-md); }
.go { position: absolute; top: 22px; right: 18px; color: var(--ink-3); pointer-events: none; }
.board { padding: 24px; border-radius: var(--r-lg); background: var(--surface-2); }
.board .title::after { border-radius: var(--r-lg); }
.board h2 { flex: none; margin-top: auto; font-size: var(--fs-xl); }
.board > .go { top: 36px; right: 20px; }
.board > .chips > .chip:not(.warn) { background: var(--surface-3); }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { max-width: 100%; white-space: normal; }
.none { border-radius: var(--r-lg); background: var(--surface-2); }
#school-portal-directory { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
#school-portal-heading { font-size: var(--fs-xl); }
.directory .tile { gap: 4px; padding-right: 46px; }
.portal-address { font-size: var(--fs-sm); color: var(--ink-2); }
.group-buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.featured, .tile { overflow-wrap: anywhere; }
@media (hover: hover) {
  .task:not([aria-pressed='true']):hover { background: var(--surface-2); color: var(--ink); }
  .tile:hover { border-color: var(--info); box-shadow: var(--shadow-raised); }
}
@media (min-width: 621px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .shelf .tile:not(.board) { min-height: 168px; } }
@media (min-width: 881px) {
  .top:has(> .featured + .board) { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
  .featured, .shelf:not(.pair) .top:has(> .featured) > .board { min-height: 200px; }
  .pair { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 12px; }
  .pair > .grid { grid-template-columns: minmax(0, 1fr); }
  .pair .tile { border-radius: var(--r-lg); }
  .pair .tile:not(.board) { padding: 24px; }
}
@media (min-width: 621px) and (max-width: 1099.98px) { .shelf .grid > .tile:nth-child(2n + 3):last-child { grid-column: 1 / -1; min-height: 0; } }
@media (min-width: 1100px) {
  .shelf:not(.pair) > .grid, .directory { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .shelf:not(.pair) > .grid:has(> :nth-child(2):last-child), .directory:has(> :nth-child(2):last-child) { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .shelf .grid > .tile:nth-child(3n + 4):last-child { grid-column: 1 / -1; min-height: 0; }
}
@media (max-width: 620px) { .featured, .board { padding: 18px; } .board > .go { top: 30px; } }
</style>
