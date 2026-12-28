<script setup lang="ts">
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { ADVISOR_MESSAGES } from './messages.js';

defineProps<{ busy: boolean; error: string | null }>();
defineEmits<{ agree: []; later: [] }>();
const m = useMessages(ADVISOR_MESSAGES);
</script>

<template>
  <section class="card flush" aria-labelledby="advisor-consent-title" data-test="consent">
    <div class="card-head"><h2 id="advisor-consent-title">{{ m.consentTitle }}</h2></div>
    <div class="consent-body">
      <p class="t2">{{ m.consentReason }}</p>
      <div class="lists">
        <div class="box">
          <h3><Icon name="send" size="sm" />{{ m.sentTitle }}</h3>
          <ul>
            <li v-for="item in m.sent" :key="item">{{ item }}</li>
          </ul>
        </div>
        <div class="box">
          <h3><Icon name="lock" size="sm" />{{ m.neverTitle }}</h3>
          <ul>
            <li v-for="item in m.never" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
      <ul class="terms">
        <li v-for="term in m.consentTerms" :key="term"><Icon name="check" size="sm" />{{ term }}</li>
      </ul>
      <div class="consent-foot">
        <p class="field-msg" :role="error ? 'alert' : undefined">{{ error }}</p>
        <div class="head-actions choices">
          <button class="btn primary wrap" type="button" :disabled="busy" data-test="agree" @click="$emit('agree')">{{ m.shareRecord }}</button>
          <button class="btn wrap" type="button" :disabled="busy" data-test="not-now" @click="$emit('later')">{{ m.notNow }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.consent-body { display: grid; gap: 16px; padding: 0 22px 22px; }
.consent-body > p { max-width: 76ch; }
.lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
h3 { display: flex; align-items: center; gap: 8px; font-size: var(--fs-md); }
h3 .icon { color: var(--ink-3); }
ul { margin: 8px 0 0; padding-left: 24px; display: grid; gap: 4px; font-size: var(--fs-md); color: var(--ink-2); }
.terms { list-style: none; margin: 0; padding: 0; }
.terms li { display: flex; align-items: flex-start; gap: 8px; }
.terms .icon { flex: none; margin-top: 4px; color: var(--ink-3); }
.consent-foot { display: grid; gap: 8px; }
.field-msg:empty { display: none; }
@media (max-width: 960px) {
  .choices { display: grid; grid-template-columns: 1fr 1fr; }
  .choices .btn { min-height: var(--tap-height); }
}
@media (max-width: 620px) {
  .consent-body { padding: 0 16px 16px; }
  .choices { grid-template-columns: 1fr; }
}
</style>
