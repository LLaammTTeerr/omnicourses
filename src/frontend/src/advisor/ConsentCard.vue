<script setup lang="ts">
import { vBusy } from '../components/busy.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { ADVISOR_MESSAGES } from './messages.js';

defineProps<{ busy: boolean; error: string | null }>();
defineEmits<{ agree: []; later: [] }>();
const m = useMessages(ADVISOR_MESSAGES);
</script>

<template>
  <section class="consent-sheet" aria-labelledby="advisor-consent-title" data-test="consent">
    <div class="consent-body">
      <span class="ai-pill" aria-hidden="true">AI</span>
      <h2 id="advisor-consent-title">{{ m.consentTitle }}</h2>
      <p class="t2">{{ m.consentReason }}</p>
      <div class="lists">
        <div class="box">
          <h3><Icon name="send" size="sm" />{{ m.sentTitle }}</h3>
          <ul>
            <li v-for="item in m.sent" :key="item"><Icon name="check" size="sm" class="yes" />{{ item }}</li>
          </ul>
        </div>
        <div class="box">
          <h3><Icon name="lock" size="sm" />{{ m.neverTitle }}</h3>
          <ul>
            <li v-for="item in m.never" :key="item"><Icon name="x" size="sm" class="no" />{{ item }}</li>
          </ul>
        </div>
      </div>
      <ul class="terms">
        <li v-for="term in m.consentTerms" :key="term"><Icon name="check" size="sm" />{{ term }}</li>
      </ul>
      <div class="consent-foot">
        <p class="field-msg" :role="error ? 'alert' : undefined">{{ error }}</p>
        <div class="head-actions choices">
          <button class="btn primary wrap" type="button" v-busy="busy" data-test="agree" @click="$emit('agree')">{{ m.shareRecord }}</button>
          <button class="btn wrap" type="button" v-busy="busy" data-test="not-now" @click="$emit('later')">{{ m.notNow }}</button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.consent-sheet {
  --ai: #fff4e8; --ai-line: #f5d9b8; --ai-ink: #7a4510;
  width: 100%; max-width: 760px; margin-inline: auto; background: var(--ai); border: 1px solid var(--ai-line); border-radius: var(--r); min-width: 0;
}
@media screen { :root[data-theme='dark'] .consent-sheet { --ai: #2a1f14; --ai-line: #4d3620; --ai-ink: #f3c797; } }
.consent-body { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 28px; }
.consent-body > p { max-width: 76ch; }
.ai-pill { justify-self: start; padding: 1px 10px; border: 1px solid var(--ai-line); border-radius: var(--r-pill); font-size: var(--fs-sm); font-weight: 600; color: var(--ai-ink); }
h2 { font-size: var(--fs-2xl); text-wrap: balance; }
.lists { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
.lists .box { background: var(--surface); }
h3 { display: flex; align-items: center; gap: 8px; font-size: var(--fs-md); }
h3 .icon { color: var(--ink-3); }
ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 6px; font-size: var(--fs-md); color: var(--ink-2); }
li { display: flex; align-items: flex-start; gap: 8px; }
li .icon { flex: none; margin-top: 3px; }
.yes { color: var(--ok); }
.no { color: var(--bad); }
.terms { margin: 0; }
.terms .icon { color: var(--ink-3); }
.consent-foot { display: grid; gap: 8px; }
.consent-foot .head-actions { justify-content: flex-start; }
.field-msg:empty { display: none; }
@media (max-width: 960px) {
  .choices { display: grid; grid-template-columns: 1fr 1fr; }
  .choices .btn { min-height: var(--tap-height); }
}
@media (max-width: 620px) {
  .consent-body { padding: 16px; }
  h2 { font-size: var(--fs-xl); }
  .choices { grid-template-columns: 1fr; }
}
</style>
