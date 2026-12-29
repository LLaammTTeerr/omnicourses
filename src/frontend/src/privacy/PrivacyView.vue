<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { SETTINGS_MESSAGES } from '../account/messages.js';
import { formatDate, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { PRIVACY_MESSAGES, PRIVACY_UPDATED_ON } from './messages.js';

const YOUR_DATA = { name: 'settings', hash: '#data' } as const;
const NAME_END = ': ';

const locale = useLocale();
const m = useMessages(PRIVACY_MESSAGES);
const settings = useMessages(SETTINGS_MESSAGES);

const exportPath = computed(() => ({ settings: settings.value.title, section: settings.value.data, button: settings.value.export }));
const deletePath = computed(() => ({ settings: settings.value.title, section: settings.value.data, button: settings.value.delete }));

function namedItem(sentence: string): { name: string | null; what: string } {
  const end = sentence.indexOf(NAME_END);
  return end < 0 ? { name: null, what: sentence } : { name: sentence.slice(0, end + 1), what: sentence.slice(end + NAME_END.length) };
}
const stored = computed(() => m.value.stored.map(namedItem));

usePageTitle(() => m.value.title);
</script>

<template>
  <article class="page privacy">
    <header>
      <h1>{{ m.title }}</h1>
      <p class="lead">{{ m.lead }}</p>
      <p class="updated">{{ m.updated(formatDate(PRIVACY_UPDATED_ON, locale.lang)) }}</p>
    </header>

    <section class="card flush" aria-labelledby="privacy-stored">
      <div class="card-head"><h2 id="privacy-stored">{{ m.storedTitle }}</h2></div>
      <p class="intro">{{ m.storedIntro }}</p>
      <ul class="stored" data-test="stored">
        <li v-for="item in stored" :key="item.what"><b v-if="item.name">{{ item.name }}</b> <span :class="{ alone: !item.name }">{{ item.what }}</span></li>
      </ul>
      <div class="body after-list">
        <p>{{ m.notExported }}</p>
        <p class="promise"><Icon name="key" /><span>{{ m.noPortalPassword }}</span></p>
      </div>
    </section>

    <section class="card flush" aria-labelledby="privacy-kept">
      <div class="card-head"><h2 id="privacy-kept">{{ m.keptTitle }}</h2></div>
      <div class="body"><p>{{ m.kept }}</p></div>
    </section>

    <section class="card flush" aria-labelledby="privacy-control">
      <div class="card-head"><h2 id="privacy-control">{{ m.controlTitle }}</h2></div>
      <div class="body">
        <p data-test="export">{{ m.exportHow(exportPath) }}</p>
        <p data-test="delete">{{ m.deleteHow(deletePath) }} {{ m.deleteGrace }}</p>
        <RouterLink class="link" :to="YOUR_DATA" data-test="open-data">{{ m.openData(settings.data) }}<Icon name="right" size="sm" /></RouterLink>
      </div>
    </section>

    <section class="card flush" aria-labelledby="privacy-backups">
      <div class="card-head"><h2 id="privacy-backups">{{ m.backupsTitle }}</h2></div>
      <ul class="facts">
        <li v-for="item in m.backups" :key="item">{{ item }}</li>
      </ul>
    </section>

    <section class="card flush" aria-labelledby="privacy-mail">
      <div class="card-head"><h2 id="privacy-mail">{{ m.mailTitle }}</h2></div>
      <div class="body"><p>{{ m.mail }}</p></div>
    </section>
    <section class="card flush" aria-labelledby="privacy-network">
      <div class="card-head"><h2 id="privacy-network">{{ m.networkTitle }}</h2></div>
      <div class="body"><p>{{ m.network }}</p></div>
    </section>

    <section class="card flush" aria-labelledby="privacy-ai">
      <div class="card-head"><h2 id="privacy-ai">{{ m.aiTitle }}</h2></div>
      <ul class="facts">
        <li v-for="item in m.ai" :key="item">{{ item }}</li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.privacy { max-width: 800px; }
.lead { margin-top: 8px; color: var(--ink-2); }
.updated { margin-top: 8px; font-size: var(--fs-sm); color: var(--ink-3); }
.intro { padding: 8px var(--inset) 4px; color: var(--ink-2); }
.stored { list-style: none; margin: 0; padding: 0 var(--inset); }
.stored > li { display: grid; grid-template-columns: 144px minmax(0, 1fr); gap: 4px 16px; padding: 12px 0; color: var(--ink-2); }
.stored > li + li { border-top: 1px solid var(--line); }
.stored b { font-weight: 600; color: var(--ink); }
.stored .alone { grid-column: 1 / -1; }
.facts { margin: 0; padding: 8px var(--inset) 18px 40px; display: grid; gap: 12px; color: var(--ink-2); }
.body { display: grid; justify-items: start; gap: 12px; padding: 8px var(--inset) 18px; color: var(--ink-2); }
.after-list { border-top: 1px solid var(--line); padding-top: 12px; }
.promise { display: flex; align-items: flex-start; gap: 8px; font-weight: 600; color: var(--ink); }
.promise .icon { flex: none; margin-top: 2px; color: var(--ink-3); }
.body .link { display: inline-flex; align-items: center; gap: 6px; }
p, li { overflow-wrap: anywhere; }
@media (max-width: 620px) {
  .stored > li { grid-template-columns: minmax(0, 1fr); }
  .facts { padding: 8px 16px 16px 36px; }
}
</style>
