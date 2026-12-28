<script setup lang="ts">
import { computed, ref } from 'vue';
import { runThenFocus } from '../focus.js';
import { RouterLink } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import ExternalLink from '../components/ExternalLink.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import { formatDate, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import NextTermCodes from '../plans/NextTermCodes.vue';
import Icon from '../shell/Icon.vue';
import ContentLink from './ContentLink.vue';
import { fetchGuide } from './api.js';
import GuideGroupIcon from './GuideGroupIcon.vue';
import { GUIDE_MESSAGES } from './messages.js';
import { pickText } from './pick-text.js';
import { BOARD_GUIDE_ID, BOARD_ICON, neverChecked } from './present.js';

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
    <RouterLink v-if="!missing" class="link back" :to="{ name: 'guides' }">{{ m.allGuides }}</RouterLink>

    <div v-if="missing" class="not-found" data-test="not-found">
      <h1>{{ m.notFoundTitle }}</h1>
      <RouterLink class="btn" :to="{ name: 'guides' }">{{ m.allGuides }}</RouterLink>
    </div>
    <template v-else-if="t === null">
      <h1>{{ m.guides }}</h1>
      <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
        <template #skeleton>
          <div class="layout">
            <div class="side"><div class="facts"><Skeleton shape="block" height="40px" /><Skeleton shape="text" :lines="6" /></div></div>
            <div class="column"><Skeleton shape="row" :count="4" :columns="1" height="64px" /></div>
          </div>
        </template>
      </LoadSwap>
    </template>

    <article v-else class="guide">
      <header class="head">
        <div class="head-row">
          <GuideGroupIcon v-if="guide" :group="guide.group" :icon="guide.id === BOARD_GUIDE_ID ? BOARD_ICON : undefined" large />
          <div class="head-text">
            <h1 :lang="textLang">{{ t.title }}</h1>
            <p class="chips">
              <span v-if="guide" class="chip">{{ m.groups[guide.group] }}</span>
              <span class="chip" data-test="version-number">{{ m.version }} {{ t.version }}</span>
              <span class="chip" :class="{ warn: t.outOfDate }" data-test="last-checked">{{ neverChecked(t.lastCheckedOn) ? m.notChecked : `${m.lastChecked} ${date(t.lastCheckedOn)}` }}</span>
            </p>
          </div>
        </div>
        <p v-if="textLang" class="callout" role="note"><Icon name="globe" /><span>{{ m.fallbackNote }}</span></p>
        <p v-if="t.outOfDate" class="callout warn" role="note" data-test="out-of-date"><Icon name="alert" /><span>{{ neverChecked(t.lastCheckedOn) ? m.notCheckedText : m.outOfDateText(date(t.lastCheckedOn)) }}</span></p>
      </header>

      <section v-if="t.portals.length">
        <h2 class="sr-only">{{ m.board }}</h2>
        <ul class="board" :lang="textLang" data-test="board">
          <li v-for="portal in t.portals" :key="portal.url">
            <GuideGroupIcon group="accounts-and-portals" :icon="BOARD_ICON" />
            <ExternalLink class="board-name" :href="portal.url">{{ portal.name }}</ExternalLink>
            <Icon name="external" size="sm" class="go" />
            <span class="host">{{ host(portal.url) }}</span>
            <span>{{ portal.purpose }}</span>
            <span class="board-account"><Icon name="key" size="sm" /><span><span class="sr-only" :lang="locale.lang">{{ m.account }}: </span>{{ portal.account }}</span></span>
          </li>
        </ul>
      </section>

      <div class="layout">
        <aside class="side" :aria-label="m.where">
          <div class="facts">
            <ExternalLink class="btn primary wrap open-portal" :href="t.portal.url" data-test="open-portal">{{ m.openPortal(t.portal.name) }}<Icon name="external" size="sm" /></ExternalLink>
            <dl class="kv">
              <div>
                <dt><Icon name="clock" size="sm" />{{ m.when }}</dt>
                <dd :lang="textLang">{{ t.when.text }}</dd>
                <dd v-if="t.when.announcement"><ContentLink :link="t.when.announcement" /></dd>
              </div>
              <div v-if="t.prepare.length">
                <dt><Icon name="file" size="sm" />{{ m.prepare }}</dt>
                <dd v-for="(item, i) in t.prepare" :key="i" :lang="textLang">
                  {{ item.text }}
                  <ContentLink v-if="item.link" :link="item.link" />
                </dd>
              </div>
              <div data-test="account">
                <dt><Icon name="key" size="sm" />{{ m.account }}</dt>
                <dd :lang="textLang">{{ t.portal.account }}</dd>
              </div>
              <div>
                <dt><Icon name="globe" size="sm" />{{ m.portal }}</dt>
                <dd class="host">{{ host(t.portal.url) }}</dd>
              </div>
              <div>
                <dt><Icon name="cap" size="sm" />{{ m.appliesTo }}</dt>
                <dd :lang="textLang">{{ t.appliesTo }}</dd>
              </div>
            </dl>
            <div class="checked" data-test="version">
              <button class="link history" type="button" :aria-expanded="historyOpen" aria-controls="guide-history" @click="historyOpen = !historyOpen">{{ m.history }}</button>
              <div id="guide-history" class="collapse" :class="{ open: historyOpen }">
                <div>
                  <p v-if="!neverChecked(t.lastCheckedOn)">{{ m.checkedBy(t.lastCheckedBy) }}</p>
                  <p :lang="textLang">{{ t.changeNote }}</p>
                </div>
              </div>
            </div>
          </div>
          <NextTermCodes v-if="guide?.id === REGISTRATION_GUIDE_ID" />
        </aside>

        <div class="column">
          <p class="lead" :lang="textLang">{{ t.summary }}</p>
          <section>
            <h2 class="sr-only">{{ m.steps }}</h2>
            <ol class="steps" :lang="textLang" data-test="steps">
              <li v-for="(step, i) in t.steps" :key="i">
                <div>
                  {{ step.text }}
                  <ContentLink v-if="step.link" :link="step.link" />
                </div>
              </li>
            </ol>
          </section>

          <div v-if="t.notes.length || t.ifPortalDown" class="note-cards">
            <section v-if="t.notes.length" class="note-card">
              <h2><Icon name="info" size="sm" />{{ m.notes }}</h2>
              <ul class="lined">
                <li v-for="(note, i) in t.notes" :key="i">
                  <p class="reading" :lang="textLang">{{ note.text }}</p>
                  <p class="quiet">
                    <ExternalLink v-if="note.source.kind === 'regulation'" class="link" :href="note.source.url" :lang="textLang"
                      >{{ note.source.document }}, {{ note.source.clause }}</ExternalLink
                    >
                    <template v-else>{{ m.teamExperience }}</template>
                  </p>
                </li>
              </ul>
            </section>
            <section v-if="t.ifPortalDown" class="note-card warn">
              <h2><Icon name="alert" size="sm" />{{ m.ifPortalDown }}</h2>
              <p class="reading" :lang="textLang">{{ t.ifPortalDown }}</p>
            </section>
          </div>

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
.guide-page { --measure: 68ch; max-width: 1020px; gap: 14px; }
.back, .not-found > .btn { justify-self: start; }
.back { font-size: var(--fs-md); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
.guide-page:focus { outline: none; }
.not-found, .guide { display: grid; grid-template-columns: minmax(0, 1fr); gap: 24px; }
.head { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.head-row { display: flex; align-items: center; gap: 16px; }
.head-text { display: grid; gap: 4px; min-width: 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chips > * { max-width: 100%; white-space: normal; }
.head .callout { margin: 0; border-color: transparent; }
h2 { font-size: var(--fs-lg); margin: 0 0 12px; }
.layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }
.column { display: grid; grid-template-columns: minmax(0, 1fr); gap: 28px; align-content: start; min-width: 0; }
.lead { max-width: var(--measure); font-size: var(--fs-xl); font-weight: 500; line-height: 1.4; letter-spacing: -0.012em; }
.reading { max-width: var(--measure); margin: 0; }
.host, .quiet { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.side { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; min-width: 0; }
.facts { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; min-width: 0; padding: 18px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface-2); }
.open-portal { min-height: 52px; border-radius: var(--r); font-size: var(--fs-body); text-align: center; }
.open-portal > .icon { flex: none; }
.kv { margin: 0; display: grid; gap: 14px; }
.kv > div { position: relative; display: grid; gap: 2px; min-height: 32px; padding-left: 42px; }
.kv dt { font-size: var(--fs-xs); font-weight: 600; color: var(--ink-2); }
.kv dt > .icon { position: absolute; left: 0; top: 1px; box-sizing: border-box; width: 30px; height: 30px; padding: 7px; border-radius: var(--r-sm); background: var(--surface); color: var(--ink-2); }
.kv dd { margin: 0; color: var(--ink); font-size: var(--fs-md); line-height: 1.4; }
.kv dd + dd { margin-top: 4px; }
.plain, .lined, .steps, .board { list-style: none; margin: 0; padding: 0; }
.plain { display: grid; gap: 8px; }
.lined > li { display: grid; gap: 4px; padding-block: 12px; }
.lined > li:first-child { padding-top: 0; }
.lined > li:last-child { padding-bottom: 0; }
.lined > li + li { border-top: 1px solid var(--line); }
.board { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
.board > li {
  position: relative; display: grid; gap: 4px; align-content: start; min-width: 0; padding: 18px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface); font-size: var(--fs-md);
  transition: border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out);
}
.board-name { margin-top: 8px; font-size: var(--fs-body); font-weight: 600; text-decoration: none; }
.board-name::after { content: ''; position: absolute; inset: 0; border-radius: var(--r); }
.board-name:focus-visible { outline: none; }
.board-name:focus-visible::after { outline: 2px solid var(--info); outline-offset: 2px; }
.board .go { position: absolute; top: 30px; right: 18px; color: var(--ink-3); pointer-events: none; }
.board-account { display: flex; align-items: flex-start; gap: 6px; margin-top: auto; padding-top: 4px; color: var(--ink-2); font-size: var(--fs-sm); }
.board-account > .icon { flex: none; margin-top: 2px; }
@media (hover: hover) { .board > li:hover { border-color: var(--info); box-shadow: var(--shadow-raised); } }
.steps { counter-reset: step; }
.steps li { position: relative; counter-increment: step; display: grid; grid-template-columns: 36px minmax(0, var(--measure)); grid-template-rows: auto minmax(0, 1fr); column-gap: 16px; align-items: start; }
.steps li > div { grid-column: 2; grid-row: 1 / -1; min-height: 58px; padding: 6px 0 22px; }
.steps li:last-child > div { min-height: 0; padding-bottom: 0; }
.steps li:not(:last-child)::after { content: ''; grid-column: 1; grid-row: 2; align-self: stretch; justify-self: center; margin-block: 2px; border-left: 2px solid var(--edge-strong); }
.steps li::before {
  content: counter(step); width: 36px; height: 36px; border-radius: var(--r-pill); display: grid; place-items: center;
  background: var(--acc-bg); color: var(--acc-ink); font-size: var(--fs-body); font-weight: 700; line-height: var(--label-line); font-variant-numeric: tabular-nums;
}
.note-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 12px; }
.note-card { min-width: 0; padding: 16px; border: 1px solid var(--line); border-radius: var(--r); background: var(--surface-2); font-size: var(--fs-md); }
.note-card .reading { color: var(--ink-2); }
.note-card h2 { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; font-size: var(--fs-body); }
.note-card.warn { border-color: transparent; background: color-mix(in oklab, var(--warn) 14%, var(--surface)); }
.note-card.warn h2 > .icon { color: color-mix(in oklab, var(--warn) 72%, var(--ink)); }
.history { min-height: 24px; font-size: var(--fs-md); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 3px; }
.checked { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: start; gap: 8px; font-size: var(--fs-sm); color: var(--ink-2); }
.checked p { margin: 0; }
a, p, li, dd, h1 { overflow-wrap: anywhere; }
@media (min-width: 621px) {
  .board { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (min-width: 621px) and (max-width: 899.98px) { .board > li:nth-child(2n + 3):last-child { grid-column: 1 / -1; } }
@media (min-width: 900px) {
  .board { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .board > li:nth-child(3n + 4):last-child { grid-column: 1 / -1; }
  .layout { grid-template-columns: minmax(0, 1fr) 320px; gap: 40px; align-items: start; }
  .layout > .side { grid-column: 2; grid-row: 1; position: sticky; top: calc(var(--topbar-height, 0px) + 16px); }
  .layout > .column { grid-column: 1; grid-row: 1; }
}
</style>
