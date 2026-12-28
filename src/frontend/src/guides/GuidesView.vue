<script setup lang="ts">
import { computed, nextTick, ref, useId } from 'vue';
import { runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import ExternalLink from '../components/ExternalLink.vue';
import { isSafeLink } from '../components/external-link.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { formatDate, LANGUAGES, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { fetchGuides, GUIDE_GROUPS, type GuideGroup, type GuideLang, type GuidePortal } from './api.js';
import { GUIDE_MESSAGES } from './messages.js';
import { pickText } from './pick-text.js';
import { GUIDE_GROUP_ICONS } from './present.js';
import { matches } from './search.js';

const SKELETON_GROUPS = 4;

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

const sections = computed(() => {
  const entries = (guides.value ?? [])
    .flatMap((guide) => {
      const picked = pickText(guide.texts, locale.lang);
      return picked && matches(guide, query.value, picked.text) ? [{ guide, ...picked }] : [];
    });
  const collator = new Intl.Collator(LANGUAGES[locale.lang].tag);
  return GUIDE_GROUPS.map((group) => ({
    group,
    entries: entries.filter((e) => e.guide.group === group).sort((a, b) => collator.compare(a.text.title, b.text.title)),
  })).filter((section) => section.entries.length > 0);
});

const groupsWithGuides = computed(() => GUIDE_GROUPS.filter((group) => guides.value?.some((g) => g.group === group)));

const groupId = (group: GuideGroup) => `group-${group}`;

function revealSearch(event: FocusEvent): void {
  const input = event.currentTarget as HTMLInputElement;
  requestAnimationFrame(() => {
    const topReserve = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    if (document.activeElement === input && input.getBoundingClientRect().top < topReserve) {
      input.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
  });
}

async function browse(group: GuideGroup): Promise<void> {
  query.value = '';
  await nextTick();
  document.getElementById(groupId(group))?.focus();
}

usePageTitle(() => m.value.listTitle);
</script>

<template>
  <section class="page guides" :aria-busy="status === 'loading'">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.listTitle }}</h1>
        <p>{{ m.noPortalAccess }}</p>
      </div>
    </header>

    <div class="search">
      <label class="sr-only" for="guide-search">{{ m.searchLabel }}</label>
      <Icon name="search" size="sm" />
      <input
        id="guide-search"
        v-model="query"
        class="input"
        type="search"
        :placeholder="m.searchPlaceholder"
        autocomplete="off"
        aria-controls="guide-results"
        @focus="revealSearch"
      />
    </div>

    <div id="guide-results">
      <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
        <template #skeleton>
          <div class="groups"><div v-for="card in SKELETON_GROUPS" :key="card" class="card"><Skeleton shape="row" :count="2" /></div></div>
        </template>
        <div v-if="guides?.length === 0" class="card"><EmptyState icon="book" as="h2" :title="m.noGuides" /></div>
        <div v-else class="groups">
          <section v-for="{ group, entries } in sections" :key="group" class="card flush" :aria-labelledby="groupId(group)">
            <div class="card-head">
              <span class="group-icon" aria-hidden="true"><Icon :name="GUIDE_GROUP_ICONS[group]" /></span>
              <h2 :id="groupId(group)" tabindex="-1">{{ m.groups[group] }}</h2>
            </div>
            <ul class="entries">
              <li v-for="entry in entries" :key="entry.guide.id" class="entry" :data-test="`guide-${entry.guide.id}`">
                <div class="entry-text">
                  <RouterLink class="title" data-test="title" :to="{ name: 'guide', params: { id: entry.guide.id } }" :lang="entry.lang">
                    {{ entry.text.title }}
                  </RouterLink>
                  <p class="meta">
                    <span :lang="entry.lang">{{ entry.text.portal.name }}</span> · {{ m.account }}
                    <span :lang="entry.lang">{{ entry.text.portal.account }}</span>
                  </p>
                  <p v-if="!entry.text.outOfDate" class="meta">{{ m.checkedOn(formatDate(entry.text.lastCheckedOn, locale.lang)) }}</p>
                  <p v-if="entry.text.outOfDate || entry.fallback" class="chips">
                    <span v-if="entry.text.outOfDate" class="chip warn"><Icon name="alert" size="sm" />{{ m.outOfDateChip }}</span>
                    <span v-if="entry.fallback" class="chip"><Icon name="globe" size="sm" />{{ m.onlyOtherLanguage }}</span>
                  </p>
                </div>
                <ExternalLink class="btn sm portal-button" data-test="portal" :href="entry.text.portal.url">
                  {{ m.openPortalShort }}<span class="sr-only" :lang="entry.lang">: {{ entry.text.portal.name }}</span>
                </ExternalLink>
              </li>
            </ul>
          </section>
        </div>
      </LoadSwap>
      <StatusRegion>
        <div v-if="guides?.length && sections.length === 0" class="card" data-test="no-match">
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

    <section v-if="portalDirectory.length" id="school-portal-directory" class="card flush" aria-labelledby="school-portal-heading">
      <div class="card-head">
        <span class="group-icon" aria-hidden="true"><Icon name="globe" /></span>
        <h2 id="school-portal-heading">{{ m.board }}</h2>
      </div>
      <ul class="directory">
        <li v-for="({ portal, lang }, index) in portalDirectory" :key="portal.url">
          <ExternalLink class="link" :href="portal.url" :aria-describedby="`${portalAddressId}-${index}`">
            <span :lang="lang">{{ portal.name }}</span>
          </ExternalLink>
          <span :id="`${portalAddressId}-${index}`" class="portal-address">{{ portal.url.replace(/^https:\/\//i, '') }}</span>
        </li>
      </ul>
    </section>
  </section>
</template>

<style scoped>
.search { position: relative; max-width: 560px; }
.search > .icon { position: absolute; left: 14px; top: 50%; transform: translateY(-50%); color: var(--ink-3); }
.search .input { width: 100%; min-height: 44px; padding-left: 40px; }
#guide-results { min-width: 0; }
.groups { display: grid; gap: 16px; align-items: start; grid-template-columns: repeat(auto-fill, minmax(min(100%, 400px), 1fr)); }
.card-head h2 { flex: 1; min-width: 0; }
.card-head h2:focus { outline: none; }
.group-icon { display: grid; place-items: center; width: 32px; height: 32px; border-radius: var(--r-xs); background: var(--surface-3); color: var(--ink-2); flex: none; }
.entries, .directory, .group-buttons { list-style: none; margin: 0; padding: 0; }
.entry { position: relative; display: flex; align-items: center; gap: 12px 16px; padding: 14px 22px; border-top: 1px solid var(--line); transition: background-color var(--dur-small) var(--ease-out); }
.entry:first-child { border-top: 0; }
.entry:last-child { border-radius: 0 0 var(--r) var(--r); }
.entry-text { flex: 1; min-width: 0; display: grid; gap: 4px; }
.title { font-weight: 600; line-height: 1.35; color: var(--ink); text-decoration: none; }
.title::after { content: ''; position: absolute; inset: 0; }
.portal-button { position: relative; flex: none; }
.meta { margin: 0; color: var(--ink-3); font-size: var(--fs-sm); }
.chips { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 6px; }
.meta, .title, .directory li { overflow-wrap: anywhere; }
.directory { display: grid; gap: 12px 22px; padding: 8px 22px 18px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); }
.directory li { display: grid; gap: 2px; align-content: start; justify-items: start; min-width: 0; }
.portal-address { font-size: var(--fs-sm); color: var(--ink-3); }
.group-buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
@media (hover: hover) {
  .entry:hover { background: var(--surface-2); }
}
@media (max-width: 620px) {
  .entry { flex-wrap: wrap; padding: 14px 16px; }
  .entry-text { flex-basis: 100%; }
  .directory { padding: 8px 16px 16px; }
}
</style>
