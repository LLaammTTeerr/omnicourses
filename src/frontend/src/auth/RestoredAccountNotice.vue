<script setup lang="ts">
import { watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import { MAIN_ID } from '../shell/skip.js';
import { AUTH_MESSAGES } from './messages.js';
import { useAuth } from './store.js';

const auth = useAuth();
const m = useMessages(AUTH_MESSAGES);
const route = useRoute();
let openedSharing = false;

watch(() => route.fullPath, () => {
  if (openedSharing && route.name === 'plan-list' && route.query.share === '1') auth.dismissRestoredNotice();
  openedSharing = false;
});

function dismiss(): void {
  auth.dismissRestoredNotice();
  document.getElementById(MAIN_ID)?.focus();
}
</script>

<template>
  <div :class="{ 'callout info restored': auth.restoredNotice }" data-test="restored-account">
    <StatusRegion>
      <div v-if="auth.restoredNotice">
        <b>{{ m.restored }}</b>
        <p>{{ m.restoredSharing }}</p>
      </div>
    </StatusRegion>
    <div v-if="auth.restoredNotice" class="actions">
      <RouterLink class="btn sm" :to="{ name: 'plan-list', query: { share: '1' } }" @click="openedSharing = true">{{ m.choosePlanToShare }}</RouterLink>
      <button class="btn sm ghost" type="button" @click="dismiss">{{ m.dismissRestored }}</button>
    </div>
  </div>
</template>

<style scoped>
.restored { display: grid; gap: 8px; margin-bottom: 16px; }
.restored p { margin: 2px 0 0; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
