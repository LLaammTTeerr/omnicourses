<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ACCOUNT_STORAGE_KEYS } from '../account-storage.js';
import { failureKind } from '../api.js';
import { writeStored } from '../browser-storage.js';
import StatusRegion from '../components/StatusRegion.vue';
import { useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import { CONTENT_ID } from '../shell/skip.js';
import AuthFrame from './AuthFrame.vue';
import { confirmEmail } from './email-verification.js';
import FieldMessage from './FieldMessage.vue';
import { AUTH_MESSAGES } from './messages.js';
import { useAuth } from './store.js';
import SubmitButton from './SubmitButton.vue';

type Failure = 'verifyLinkInvalid' | 'rateLimited' | 'unreachable';

const auth = useAuth();
const route = useRoute();
const m = useMessages(AUTH_MESSAGES);
const token = computed(() => route.hash.slice(1));
const busy = ref(false);
const done = ref(false);
const failure = ref<Failure | null>(null);

function startOver(): void {
  done.value = false;
  failure.value = token.value ? null : 'verifyLinkInvalid';
}
watch(token, startOver, { immediate: true });

function bringBackNotice(): void {
  if (failure.value === 'verifyLinkInvalid') writeStored(ACCOUNT_STORAGE_KEYS.verifyEmailDismissed, null);
}
watch(failure, bringBackNotice, { immediate: true });

function failureOf(error: unknown): Failure {
  const kind = failureKind(error);
  if (kind === 'invalid') return 'verifyLinkInvalid';
  return kind === 'rate_limited' ? 'rateLimited' : 'unreachable';
}

async function confirm(): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  failure.value = null;
  try {
    await confirmEmail({ token: token.value });
    done.value = true;
    if (auth.signedIn) await auth.renew();
  } catch (error) {
    failure.value = failureOf(error);
  } finally {
    busy.value = false;
  }
  await nextTick();
  if (done.value || failure.value === 'verifyLinkInvalid') document.getElementById(CONTENT_ID)?.focus();
}

usePageTitle(() => m.value.verifyPageTitle);
</script>

<template>
  <AuthFrame :title="m.verifyPageTitle">
    <form v-if="!done && failure !== 'verifyLinkInvalid'" :aria-busy="busy" @submit.prevent="confirm">
      <p>{{ m.verifyPrompt }}</p>
      <SubmitButton :busy="busy">{{ m.verifyConfirm }}</SubmitButton>
    </form>
    <StatusRegion><p v-if="done">{{ m.verifyDone }}</p></StatusRegion>
    <FieldMessage v-if="failure" id="verify-email-failure" :text="m[failure]" alert />
    <template #other>
      <RouterLink class="link" :to="{ name: auth.signedIn ? 'dashboard' : 'sign-in' }">{{ auth.signedIn ? m.verifyOpenApp : m.signIn }}</RouterLink>
    </template>
  </AuthFrame>
</template>
