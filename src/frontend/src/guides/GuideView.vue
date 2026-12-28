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
import NextTermCodes from '../plans/NextTermCodes.vue';
import Icon from '../shell/Icon.vue';
import ContentLink from './ContentLink.vue';
import { fetchGuide } from './api.js';
import { GUIDE_MESSAGES } from './messages.js';
import { pickText } from './pick-text.js';

const REGISTRATION_GUIDE_ID = 'register-courses';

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
            <div class="card facts"><Skeleton shape="block" height="40px" /><Skeleton shape="text" :lines="6" /></div>
            <div class="card column"><Skeleton shape="row" :count="4" :columns="1" height="64px" /></div>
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
        <aside class="card facts" :aria-label="m.where">
          <div class="portal">
            <ExternalLink class="btn primary wrap open-portal" :href="t.portal.url" data-test="open-portal">{{ m.openPortal(t.portal.name) }}<Icon name="external" size="sm" /></ExternalLink>
            <p class="host">{{ host(t.portal.url) }}</p>
          </div>
          <dl class="kv">
            <div data-test="account">
              <dt class="icon-label"><Icon name="key" size="sm" />{{ m.accountFact }}</dt>
              <dd :lang="textLang">{{ t.portal.account }}</dd>
            </div>
            <div>
              <dt class="icon-label"><Icon name="clock" size="sm" />{{ m.when }}</dt>
              <dd :lang="textLang">{{ t.when.text }}</dd>
              <dd v-if="t.when.announcement"><ContentLink :link="t.when.announcement" /></dd>
            </div>
            <div v-if="t.prepare.length">
              <dt class="icon-label"><Icon name="checklist" size="sm" />{{ m.prepare }}</dt>
              <dd v-for="(item, i) in t.prepare" :key="i" :lang="textLang">
                {{ item.text }}
                <ContentLink v-if="item.link" :link="item.link" />
              </dd>
            </div>
            <div>
              <dt class="icon-label"><Icon name="cap" size="sm" />{{ m.appliesTo }}</dt>
              <dd :lang="textLang">{{ t.appliesTo }}</dd>
            </div>
          </dl>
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
        </aside>

        <div class="column">
          <NextTermCodes v-if="guide?.id === REGISTRATION_GUIDE_ID" />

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
            <ul class="lined board" :lang="textLang" data-test="board">
              <li v-for="portal in t.portals" :key="portal.url">
                <div class="board-name">
                  <ExternalLink class="link" :href="portal.url">{{ portal.name }}</ExternalLink>
                  <span class="host">{{ host(portal.url) }}</span>
                </div>
                <div class="board-use">
                  <span>{{ portal.purpose }}</span>
                  <span class="quiet">{{ m.account }} {{ portal.account }}</span>
                </div>
              </li>
            </ul>
          </section>

          <section v-if="t.ifPortalDown" class="card">
            <h2>{{ m.ifPortalDown }}</h2>
            <p class="reading" :lang="textLang">{{ t.ifPortalDown }}</p>
          </section>

          <section v-if="t.notes.length" class="card">
            <h2>{{ m.notes }}</h2>
            <ul class="lined">
              <li v-for="(note, i) in t.notes" :key="i">
                <p class="reading" :lang="textLang">{{ note.text }}</p>
                <p class="quiet">
                  {{ m.source }}
                  <ExternalLink v-if="note.source.kind === 'regulation'" class="link" :href="note.source.url" :lang="textLang"
                    >{{ note.source.document }}, {{ note.source.clause }}</ExternalLink
                  >
                  <template v-else>{{ m.teamExperience }}</template>
                </p>
              </li>
            </ul>
          </section>

          <section v-if="t.citations.length" class="card">
            <h2>{{ m.citations }}</h2>
            <ul class="plain" :lang="textLang">
              <li v-for="(citation, i) in t.citations" :key="i">
                <ExternalLink class="link" :href="citation.url">{{ citation.document }}, {{ citation.clause }}</ExternalLink>
              </li>
            </ul>
          </section>

          <section v-if="t.related.length" class="card">
            <h2>{{ m.related }}</h2>
            <ul class="plain" :lang="textLang">
              <li v-for="link in t.related" :key="link.url"><ContentLink :link="link" /></li>
            </ul>
          </section>
        </div>
      </div>
    </article>
  </section>
</template>

<style scoped>
.guide-page { --measure: 68ch; gap: 12px; }
.guide-page:focus { outline: none; }
.not-found, .guide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; }
.head { display: grid; gap: 12px; }
.head > p:not(.callout) { margin: 0; color: var(--ink-2); max-width: var(--measure); }
.head .callout { margin: 0; }
.head .callout p { margin: 4px 0 0; }
h2 { font-size: var(--fs-lg); margin: 0 0 16px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.column { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; min-width: 0; }
.reading { max-width: var(--measure); margin: 0; }
.host, .quiet { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.facts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 22px; align-content: start; }
.portal { display: grid; gap: 8px; }
.portal .host { text-align: center; }
.open-portal { text-align: center; }
.open-portal > .icon { flex: none; }
.kv { margin: 0; display: grid; gap: 16px; }
.kv > div { display: grid; gap: 4px; }
.kv dt { justify-self: start; font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); }
.kv dd { margin: 0; font-size: var(--fs-md); }
.kv dd + dd { margin-top: 4px; }
.plain, .lined, .steps { list-style: none; margin: 0; padding: 0; }
.plain { display: grid; gap: 8px; }
.lined > li { display: grid; gap: 8px; padding-block: 16px; }
.lined > li:first-child { padding-top: 0; }
.lined > li:last-child { padding-bottom: 0; }
.lined > li + li { border-top: 1px solid var(--line); }
.board-name, .board-use { display: grid; gap: 4px; align-content: start; justify-items: start; min-width: 0; font-size: var(--fs-md); }
.steps { counter-reset: step; }
.steps li { counter-increment: step; display: grid; grid-template-columns: 32px minmax(0, var(--measure)); gap: 16px; align-items: start; padding-bottom: 22px; }
.steps li:last-child { padding-bottom: 0; }
.steps li > div { padding-top: 4px; }
.steps li::before {
  content: counter(step); width: 32px; height: 32px; border-radius: var(--r-pill); display: grid; place-items: center;
  background: var(--surface-3); color: var(--ink); font-size: var(--fs-md); font-weight: 600; line-height: var(--label-line); font-variant-numeric: tabular-nums;
}
.checked { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: start; gap: 8px; padding-top: 16px; border-top: 1px solid var(--line); font-size: var(--fs-sm); color: var(--ink-2); }
.checked p { margin: 0; }
a, p, li, dd, h1 { overflow-wrap: anywhere; }
@media (min-width: 621px) {
  .board > li { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: 22px; }
}
@media (min-width: 900px) {
  .layout { grid-template-columns: minmax(0, 1fr) 320px; align-items: start; }
  .layout > .facts { grid-column: 2; grid-row: 1; position: sticky; top: calc(var(--topbar-height, 0px) + 16px); }
  .layout > .column { grid-column: 1; grid-row: 1; }
}
</style>
