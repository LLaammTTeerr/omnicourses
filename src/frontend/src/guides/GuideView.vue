<script setup lang="ts">
import { computed, ref } from 'vue';
import { runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import EmptyState from '../components/EmptyState.vue';
import ExternalLink from '../components/ExternalLink.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import { formatDate, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import ContentLink from './ContentLink.vue';
import { fetchGuide } from './api.js';
import { GUIDE_MESSAGES } from './messages.js';
import { pickText } from './pick-text.js';

const props = defineProps<{ id: string }>();
const locale = useLocale();
const m = useMessages(GUIDE_MESSAGES);

const { status, data: guide, reload } = useAsyncLoad('the guide', () => fetchGuide(props.id), () => props.id, { oldData: 'dropped with its key' });
const page = ref<HTMLElement | null>(null);

const retry = runThenFocus(reload, page);

const picked = computed(() => (guide.value ? pickText(guide.value.texts, locale.lang) : null));
const t = computed(() => picked.value?.text ?? null);
const textLang = computed(() => (picked.value?.fallback ? picked.value.lang : undefined));
const missing = computed(() => status.value === 'loaded' && picked.value === null);
const historyOpen = ref(false);
const date = (iso: string) => formatDate(iso, locale.lang);
function host(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

usePageTitle(() => t.value?.title ?? (missing.value ? m.value.notFoundTitle : m.value.guides));
</script>

<template>
  <section ref="page" class="page guide-page" tabindex="-1" :aria-busy="status === 'loading'">
    <p class="crumbs">
      <RouterLink :to="{ name: 'guides' }">{{ m.guides }}</RouterLink>
      <template v-if="guide && t"> / {{ m.groups[guide.group] }}</template>
    </p>

    <div v-if="missing" class="not-found" data-test="not-found">
      <h1>{{ m.notFoundTitle }}</h1>
      <div class="card"><EmptyState icon="search" :title="m.notFoundText"><RouterLink class="btn" :to="{ name: 'guides' }">{{ m.allGuides }}</RouterLink></EmptyState></div>
    </div>
    <template v-else-if="t === null">
      <h1>{{ m.guides }}</h1>
      <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
        <template #skeleton>
          <div class="layout">
            <div class="card where"><Skeleton shape="text" :lines="3" /></div>
            <div class="card steps-column"><Skeleton shape="row" :count="4" /></div>
          </div>
        </template>
      </LoadSwap>
    </template>

    <article v-else class="guide">
      <header class="head">
        <h1 :lang="textLang">{{ t.title }}</h1>
        <p :lang="textLang">{{ t.summary }}</p>
        <p v-if="textLang" class="callout" role="note"><Icon name="globe" /><span>{{ m.fallbackNote }}</span></p>
        <div v-if="t.outOfDate" class="callout warn" role="note" data-test="out-of-date">
          <Icon name="alert" />
          <div>
            <strong>{{ m.outOfDateTitle }}</strong>
            <p>{{ m.outOfDateText(date(t.lastCheckedOn)) }}</p>
          </div>
        </div>
      </header>

      <div class="layout">
        <section class="card where">
          <h2>{{ m.where }}</h2>
          <p>{{ m.account }} <span :lang="textLang">{{ t.portal.account }}</span></p>
          <ExternalLink class="btn primary open-portal" :href="t.portal.url" data-test="open-portal">{{ m.openPortal(t.portal.name) }}</ExternalLink>
          <p class="host">{{ host(t.portal.url) }}</p>
        </section>

        <div class="column steps-column">
          <section class="card">
            <h2>{{ m.steps }}</h2>
            <ol class="steps" :lang="textLang" data-test="steps">
              <li v-for="(step, i) in t.steps" :key="i">
                <div>
                  {{ step.text }}
                  <ContentLink v-if="step.link" :link="step.link" />
                </div>
              </li>
            </ol>
          </section>

          <section v-if="t.portals.length" class="card">
            <h2>{{ m.board }}</h2>
            <ul class="board" :lang="textLang" data-test="board">
              <li v-for="portal in t.portals" :key="portal.url">
                <ExternalLink class="link" :href="portal.url">{{ portal.name }}</ExternalLink>
                <span class="host">{{ host(portal.url) }}</span>
                <span>{{ portal.purpose }}</span>
                <span class="small t2">{{ m.account }} {{ portal.account }}</span>
              </li>
            </ul>
          </section>

          <section v-if="t.notes.length || t.ifPortalDown" class="card">
            <h2>{{ m.notes }}</h2>
            <div v-for="(note, i) in t.notes" :key="i" class="note">
              <p :lang="textLang">{{ note.text }}</p>
              <p class="source">
                {{ m.source }}
                <ExternalLink v-if="note.source.kind === 'regulation'" class="link" :href="note.source.url" :lang="textLang"
                  >{{ note.source.document }}, {{ note.source.clause }}</ExternalLink
                >
                <template v-else>{{ m.teamExperience }}</template>
              </p>
            </div>
            <div v-if="t.ifPortalDown" class="note">
              <h3>{{ m.ifPortalDown }}</h3>
              <p :lang="textLang">{{ t.ifPortalDown }}</p>
            </div>
          </section>

          <section v-if="t.citations.length" class="card">
            <h2>{{ m.citations }}</h2>
            <ul class="plain" :lang="textLang">
              <li v-for="(citation, i) in t.citations" :key="i">
                <ExternalLink class="link" :href="citation.url">{{ citation.document }}, {{ citation.clause }}</ExternalLink>
              </li>
            </ul>
          </section>
        </div>

        <aside class="column facts-column">
          <section class="card facts">
            <div>
              <h2>{{ m.when }}</h2>
              <p :lang="textLang">{{ t.when.text }}</p>
              <p v-if="t.when.announcement"><ContentLink :link="t.when.announcement" /></p>
            </div>
            <div>
              <h2>{{ m.appliesTo }}</h2>
              <p :lang="textLang">{{ t.appliesTo }}</p>
            </div>
            <div v-if="t.prepare.length">
              <h2>{{ m.prepare }}</h2>
              <ul class="plain" :lang="textLang">
                <li v-for="(item, i) in t.prepare" :key="i">
                  {{ item.text }}
                  <ContentLink v-if="item.link" :link="item.link" />
                </li>
              </ul>
            </div>
            <div v-if="t.related.length">
              <h2>{{ m.related }}</h2>
              <ul class="plain" :lang="textLang">
                <li v-for="link in t.related" :key="link.url"><ContentLink :link="link" /></li>
              </ul>
            </div>
            <div class="checked" data-test="version">
              <p>{{ m.checkedOn(date(t.lastCheckedOn)) }}</p>
              <button class="btn sm" type="button" :aria-expanded="historyOpen" aria-controls="guide-history" @click="historyOpen = !historyOpen">{{ m.history }}</button>
              <div id="guide-history" class="collapse" :class="{ open: historyOpen }">
                <div>
                  <p>{{ m.version(t.version, t.lastCheckedBy) }}</p>
                  <p :lang="textLang">{{ t.changeNote }}</p>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </article>
  </section>
</template>

<style scoped>
.guide-page { gap: 12px; }
.guide-page:focus { outline: none; }
.not-found, .guide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.head { display: grid; gap: 12px; }
.head > p:not(.callout) { margin: 0; color: var(--ink-2); max-width: 70ch; }
.head .callout { margin: 0; }
.head .callout p { margin: 4px 0 0; }
h2 { font-size: var(--fs-lg); margin: 0 0 12px; }
h3 { font-size: var(--fs-body); margin: 0 0 4px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.column { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; min-width: 0; }
.where { display: grid; gap: 12px; align-content: start; }
.where h2, .where p { margin: 0; }
.host { font-size: var(--fs-sm); color: var(--ink-3); }
.open-portal { white-space: normal; text-align: center; min-height: 44px; padding-block: 8px; }
.facts { display: grid; gap: 22px; }
.facts h2 { font-size: var(--fs-body); margin-bottom: 4px; }
.facts p { margin: 0; }
.plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.steps { counter-reset: step; margin: 0; padding: 0; list-style: none; display: grid; gap: 16px; max-width: 70ch; }
.steps li { counter-increment: step; display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: 12px; align-items: start; }
.steps li > div { padding-top: 4px; }
.steps li::before {
  content: counter(step); width: 32px; height: 32px; border-radius: var(--r-pill); display: grid; place-items: center;
  background: var(--surface-3); color: var(--ink); font-size: var(--fs-md); font-weight: 600; font-variant-numeric: tabular-nums;
}
.board { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
.board li { display: grid; gap: 4px; align-content: start; justify-items: start; padding: 12px 16px; border-radius: var(--r-sm); background: var(--surface-2); font-size: var(--fs-md); }
.note p { margin: 0 0 8px; max-width: 70ch; }
.note + .note { border-top: 1px solid var(--line); padding-top: 12px; }
.source, .checked { font-size: var(--fs-sm); color: var(--ink-3); }
.checked { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 4px 8px; padding-top: 16px; border-top: 1px solid var(--line); }
.checked p { margin: 0; }
.checked .collapse { grid-column: 1 / -1; }
a, p, li, h1 { overflow-wrap: anywhere; }
@media (min-width: 900px) {
  .layout { grid-template-columns: minmax(0, 1fr) 320px; grid-template-rows: auto 1fr; align-items: start; }
  .steps-column { grid-column: 1; grid-row: 1 / span 2; }
  .where, .facts-column { grid-column: 2; }
}
</style>
