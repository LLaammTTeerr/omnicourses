<script setup lang="ts">
import { computed, ref } from 'vue';
import { ACCOUNT_STORAGE_KEYS } from '../account-storage.js';
import { failureKind } from '../api.js';
import { readStored, writeStored } from '../browser-storage.js';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { MAIN_ID } from '../shell/skip.js';
import { sendVerificationEmail } from './email-verification.js';
import { AUTH_MESSAGES } from './messages.js';
import { useAuth } from './store.js';

type Outcome = 'verifySent' | 'verifyWait' | 'verifyFailed';

const auth = useAuth();
const m = useMessages(AUTH_MESSAGES);
const dismissedBy = ref(readStored(ACCOUNT_STORAGE_KEYS.verifyEmailDismissed));
const sending = ref(false);
const outcome = ref<Outcome | null>(null);

const shown = computed(() => auth.carried?.emailVerificationOffered === true && auth.user?.id !== dismissedBy.value);
const text = computed(() => {
  const email = auth.user?.email ?? '';
  if (outcome.value === null) return m.value.verifyWhy(email);
  return outcome.value === 'verifySent' ? m.value.verifySent(email) : m.value[outcome.value];
});

async function send(): Promise<void> {
  if (sending.value) return;
  sending.value = true;
  try {
    await sendVerificationEmail();
    outcome.value = 'verifySent';
  } catch (error) {
    const kind = failureKind(error);
    if (kind === 'unauthorized') return;
    if (kind === 'conflict') return void (await auth.renew());
    outcome.value = kind === 'rate_limited' ? 'verifyWait' : 'verifyFailed';
  } finally {
    sending.value = false;
  }
}

function dismiss(): void {
  dismissedBy.value = auth.user?.id ?? null;
  writeStored(ACCOUNT_STORAGE_KEYS.verifyEmailDismissed, dismissedBy.value);
  document.getElementById(MAIN_ID)?.focus();
}
</script>

<template>
  <div v-if="shown" class="callout info verify no-print" data-test="verify-email">
    <StatusRegion>
      <div class="news">
        <Icon name="info" />
        <div>
          <b>{{ m.verifyTitle }}</b>
          <p>{{ text }}</p>
        </div>
      </div>
    </StatusRegion>
    <div class="actions">
      <button class="btn sm" type="button" :aria-disabled="sending ? 'true' : undefined" @click="send">{{ m.verifySend }}</button>
      <button class="btn sm ghost" type="button" @click="dismiss">{{ m.dismissRestored }}</button>
    </div>
  </div>
</template>

<style scoped>
.verify { display: grid; gap: 8px; margin-bottom: 16px; }
.news { display: flex; gap: 12px; }
.verify p { margin: 2px 0 0; overflow-wrap: anywhere; }
.actions { display: flex; margin-left: 32px; flex-wrap: wrap; gap: 8px; }
</style>
