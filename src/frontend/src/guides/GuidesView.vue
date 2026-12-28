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
import { LANGUAGES, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { fetchGuides, GUIDE_GROUPS, type GuideGroup, type GuideLang, type GuidePortal } from './api.js';
import { GUIDE_MESSAGES } from './messages.js';
import { pickText } from './pick-text.js';
import { GUIDE_GROUP_ICONS } from './present.js';
import { matches } from './search.js';

const SKELETON_GUIDES = 4;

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

    <div class="search search-field">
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

    <div :class="['guide-columns', { alone: status === 'loaded' && portalDirectory.length === 0 }]">
      <div id="guide-results">
        <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
          <template #skeleton><div class="card"><Skeleton shape="row" :count="SKELETON_GUIDES" :columns="2" height="72px" /></div></template>
          <div v-if="guides?.length === 0" class="card"><EmptyState icon="book" as="h2" :title="m.noGuides" /></div>
          <div v-else-if="sections.length" class="card flush guide-list">
            <section v-for="{ group, entries } in sections" :key="group" class="guide-group" :aria-labelledby="groupId(group)">
              <h2 :id="groupId(group)" class="icon-label" tabindex="-1"><Icon :name="GUIDE_GROUP_ICONS[group]" />{{ m.groups[group] }}</h2>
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
                    <p v-if="entry.text.outOfDate || entry.fallback" class="chips">
                      <span v-if="entry.text.outOfDate" class="chip warn"><Icon name="alert" size="sm" />{{ m.outOfDateChip }}</span>
                      <span v-if="entry.fallback" class="chip"><Icon name="globe" size="sm" />{{ m.onlyOtherLanguage }}</span>
                    </p>
                  </div>
                  <Icon name="chev" size="sm" class="go" />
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
        <h2 id="school-portal-heading" class="icon-label"><Icon name="globe" />{{ m.board }}</h2>
        <ul class="directory">
          <li v-for="({ portal, lang }, index) in portalDirectory" :key="portal.url">
            <ExternalLink class="link" :href="portal.url" :aria-describedby="`${portalAddressId}-${index}`">
              <span :lang="lang">{{ portal.name }}</span>
            </ExternalLink>
            <span :id="`${portalAddressId}-${index}`" class="portal-address">{{ portal.url.replace(/^https:\/\//i, '') }}</span>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<style scoped>
.search { max-width: 560px; }
.guide-columns { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: start; }
#guide-results { min-width: 0; }
h2 { font-size: var(--fs-body); }
h2 > .icon { flex: none; color: var(--ink-3); }
h2:focus { outline: none; }
.entries, .directory, .group-buttons { list-style: none; margin: 0; padding: 0; }
.guide-list { overflow: clip; }
.guide-group + .guide-group { border-top: 1px solid var(--line); }
.guide-group > h2 { padding: 16px var(--inset) 4px; color: var(--ink-2); }
.entry { position: relative; display: flex; align-items: center; gap: 16px; padding: 16px var(--inset); transition: background-color var(--dur-small) var(--ease-out); }
.entry + .entry { border-top: 1px solid var(--line); }
.entry-text { flex: 1; min-width: 0; display: grid; gap: 4px; }
.title { font-size: var(--fs-body); font-weight: 600; line-height: 1.35; color: var(--ink); text-decoration: none; }
.title::after { content: ''; position: absolute; inset: 0; }
.go { flex: none; color: var(--ink-3); }
.meta { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); }
.chips { margin: 4px 0 0; display: flex; flex-wrap: wrap; gap: 6px; }
.meta, .title, .directory li { overflow-wrap: anywhere; }
#school-portal-directory > h2 { display: flex; padding: 18px var(--inset) 8px; }
.directory { padding-bottom: 8px; }
.directory li { display: grid; gap: 4px; justify-items: start; min-width: 0; padding: 12px var(--inset); }
.directory li + li { border-top: 1px solid var(--line); }
.portal-address { font-size: var(--fs-sm); color: var(--ink-2); }
.group-buttons { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
@media (hover: hover) {
  .entry:hover { background: var(--surface-2); }
}
@media (min-width: 761px) {
  .guide-group { display: grid; grid-template-columns: 216px minmax(0, 1fr); align-items: start; }
  .guide-group > h2 { padding-block: 16px; padding-right: 0; }
}
@media (min-width: 1100px) {
  .guide-columns:not(.alone) { grid-template-columns: minmax(0, 1fr) 320px; }
}
</style>
