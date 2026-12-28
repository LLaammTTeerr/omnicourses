<script setup lang="ts">
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { SETTINGS_MESSAGES } from '../account/messages.js';
import { formatDate, useLocale, useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { PRIVACY_MESSAGES, PRIVACY_UPDATED_ON } from './messages.js';

const YOUR_DATA = { name: 'settings', hash: '#data' } as const;

const locale = useLocale();
const m = useMessages(PRIVACY_MESSAGES);
const settings = useMessages(SETTINGS_MESSAGES);

const promises = computed<{ icon: IconName; text: string }[]>(() => [
  { icon: 'key', text: m.value.noPortalPassword },
  { icon: 'lock', text: m.value.noIdentityToAi },
  { icon: 'download', text: m.value.yourChoice },
]);

usePageTitle(() => m.value.title);
</script>

<template>
  <article class="page privacy">
    <header>
      <h1>{{ m.title }}</h1>
      <p class="updated">{{ m.updated(formatDate(PRIVACY_UPDATED_ON, locale.lang)) }}</p>
    </header>

    <section class="card flush" aria-labelledby="privacy-promises">
      <div class="card-head"><h2 id="privacy-promises">{{ m.promisesTitle }}</h2></div>
      <ul class="promises" data-test="promises">
        <li v-for="promise in promises" :key="promise.icon"><Icon :name="promise.icon" />{{ promise.text }}</li>
      </ul>
    </section>

    <section class="card flush" aria-labelledby="privacy-stored">
      <div class="card-head"><h2 id="privacy-stored">{{ m.storedTitle }}</h2></div>
      <dl class="stored" data-test="stored">
        <div v-for="item in m.stored" :key="item.name"><dt>{{ item.name }}</dt><dd>{{ item.what }}</dd></div>
      </dl>
    </section>

    <section class="card flush" aria-labelledby="privacy-ai">
      <div class="card-head"><h2 id="privacy-ai">{{ m.aiTitle }}</h2></div>
      <ul class="facts">
        <li v-for="item in m.ai" :key="item">{{ item }}</li>
      </ul>
    </section>

    <section class="card flush" aria-labelledby="privacy-control">
      <div class="card-head"><h2 id="privacy-control">{{ m.controlTitle }}</h2></div>
      <div class="choice" data-test="export">
        <p>{{ m.exportHow }}</p>
        <RouterLink class="btn" :to="YOUR_DATA"><Icon name="download" size="sm" />{{ settings.export }}</RouterLink>
      </div>
      <div class="choice" data-test="delete">
        <p>{{ m.deleteHow }}</p>
        <RouterLink class="btn" :to="YOUR_DATA"><Icon name="trash" size="sm" />{{ settings.delete }}</RouterLink>
      </div>
    </section>

    <section class="card flush" aria-labelledby="privacy-backups">
      <div class="card-head"><h2 id="privacy-backups">{{ m.backupsTitle }}</h2></div>
      <ul class="facts">
        <li v-for="item in m.backups" :key="item">{{ item }}</li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.privacy { max-width: 800px; }
.updated { margin-top: 8px; font-size: var(--fs-sm); color: var(--ink-3); }
.promises { margin: 0; padding: 12px 22px 18px; list-style: none; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; }
.promises li { display: grid; align-content: start; gap: 8px; font-weight: 600; }
.promises .icon { color: var(--ink-3); }
.stored { margin: 0; padding: 0 22px; }
.stored > div { display: grid; grid-template-columns: 144px minmax(0, 1fr); gap: 4px 16px; padding: 12px 0; border-top: 1px solid var(--line); }
.stored > div:first-child { border-top: 0; }
dt { font-weight: 600; }
dd { margin: 0; color: var(--ink-2); }
.facts { margin: 0; padding: 8px 22px 18px 40px; display: grid; gap: 12px; color: var(--ink-2); }
.choice { display: flex; align-items: center; justify-content: space-between; gap: 12px 22px; padding: 16px 22px; border-top: 1px solid var(--line); }
.card-head + .choice { border-top: 0; }
.choice p { color: var(--ink-2); }
.choice .btn { flex: none; }
p, li, dd { overflow-wrap: anywhere; }
@media (max-width: 620px) {
  .promises { grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 12px 16px 16px; }
  .promises li { grid-template-columns: auto minmax(0, 1fr); gap: 12px; }
  .stored { padding: 0 16px; }
  .stored > div { grid-template-columns: minmax(0, 1fr); }
  .facts { padding: 8px 16px 16px 36px; }
  .choice { flex-direction: column; align-items: flex-start; padding: 16px; }
}
</style>
