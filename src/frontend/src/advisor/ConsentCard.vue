<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { ADVISOR_MESSAGES } from './messages.js';

defineProps<{ busy: boolean; error: string | null }>();
defineEmits<{ agree: []; later: [] }>();
const m = useMessages(ADVISOR_MESSAGES);
</script>

<template>
  <section class="card consent" aria-labelledby="advisor-consent-title" data-test="consent">
    <h2 id="advisor-consent-title">{{ m.consentTitle }}</h2>
    <div class="lists">
      <div class="box">
        <h3><Icon name="right" size="sm" />{{ m.sentTitle }}</h3>
        <ul>
          <li v-for="item in m.sent" :key="item">{{ item }}</li>
        </ul>
      </div>
      <div class="box never">
        <h3><Icon name="lock" size="sm" />{{ m.neverTitle }}</h3>
        <ul>
          <li v-for="item in m.never" :key="item">{{ item }}</li>
        </ul>
      </div>
    </div>
    <p class="t2">{{ m.consentTerms }}</p>
    <p v-if="error" class="field-error" role="alert">{{ error }}</p>
    <div class="head-actions choices">
      <button class="btn primary" type="button" :disabled="busy" data-test="agree" @click="$emit('agree')">{{ m.agree }}</button>
      <button class="btn" type="button" :disabled="busy" data-test="not-now" @click="$emit('later')">{{ m.notNow }}</button>
    </div>
  </section>
</template>

<style scoped>
.consent { display: grid; gap: 16px; padding: 24px; }
h2 { font-size: var(--fs-2xl); }
.lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
h3 { display: flex; align-items: center; gap: 8px; font-size: var(--fs-md); }
.never h3 { color: color-mix(in oklab, var(--ok) 75%, var(--ink)); }
@media (max-width: 960px) {
  .choices { display: grid; grid-template-columns: 1fr 1fr; }
  .choices .btn { min-height: var(--tap-height); white-space: normal; }
}
@media (max-width: 620px) {
  .choices { grid-template-columns: 1fr; }
}
ul { margin: 8px 0 0; padding-left: 1.2em; display: grid; gap: 4px; font-size: var(--fs-md); color: var(--ink-2); }
</style>
