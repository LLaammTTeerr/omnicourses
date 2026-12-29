<script setup lang="ts">
import { ref, watch } from 'vue';
import { onBeforeRouteLeave, useRouter } from 'vue-router';
import { failureKind } from '../api.js';
import { isAccountLocked } from '../auth/api.js';
import { useAuth } from '../auth/store.js';
import ModalDialog from '../components/ModalDialog.vue';
import PasswordField from '../components/PasswordField.vue';
import { vBusy } from '../components/busy.js';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import { shake } from '../motion.js';
import Icon from '../shell/Icon.vue';
import type { IconName } from '../shell/icons.js';
import { useToast } from '../shell/toast.js';
import { deleteAccount } from './api.js';
import { SETTINGS_MESSAGES } from './messages.js';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuth();
const locale = useLocale();
const router = useRouter();
const toast = useToast();
const m = useMessages(SETTINGS_MESSAGES);

const password = ref('');
const wrongPassword = ref(false);
const error = ref<string | null>(null);
const form = ref<HTMLFormElement | null>(null);
const CONSEQUENCE_ICONS: readonly IconName[] = ['trash', 'logout', 'undo'];
const busy = ref(false);

watch(
  () => props.open,
  () => {
    password.value = '';
    wrongPassword.value = false;
    error.value = null;
  },
);

onBeforeRouteLeave(() => !busy.value || !auth.signedIn);

async function confirm(): Promise<void> {
  if (!password.value || busy.value) return;
  busy.value = true;
  wrongPassword.value = false;
  error.value = null;
  try {
    const { purgeAfter } = await deleteAccount({ password: password.value });
    busy.value = false;
    await router.push({ name: 'home' });
    auth.clear();
    toast.show(m.value.deleted(formatDateTime(purgeAfter, locale.lang)));
  } catch (e) {
    const kind = failureKind(e);
    if (kind === 'unauthorized') return;
    if (kind === 'forbidden') wrongPassword.value = true;
    else if (isAccountLocked(e)) error.value = m.value.accountLocked;
    else if (kind === 'rate_limited') error.value = m.value.rateLimited;
    else {
      console.error('Deleting the account failed:', e);
      error.value = kind === 'timed_out' ? m.value.noAnswer : m.value.unreachable;
    }
    shake(form.value);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <ModalDialog :open="open" role="alertdialog" labelledby="delete-title" :title="m.deleteDialogTitle" describedby="delete-body" :busy="busy" @close="emit('close')">
    <template #subtitle>{{ auth.user?.email }}</template>
    <ul id="delete-body" class="consequences">
      <li v-for="(consequence, i) in m.deleteConsequences" :key="i"><Icon :name="CONSEQUENCE_ICONS[i]!" size="sm" />{{ consequence }}</li>
    </ul>
    <form ref="form" class="delete-form" novalidate @submit.prevent="confirm">
      <PasswordField
        id="delete-password"
        v-model="password"
        :label="m.deletePassword"
        autocomplete="current-password"
        required
        autofocus
        :aria-invalid="wrongPassword ? 'true' : undefined"
        :aria-describedby="wrongPassword || error ? 'delete-error' : undefined"
      >
        <div class="form-msg answer-space">
          <p v-if="wrongPassword" id="delete-error" class="field-msg" role="alert"><Icon name="alert" size="sm" />{{ m.wrongPassword }}</p>
          <p v-else-if="error" id="delete-error" class="callout bad" role="alert"><Icon name="alert" size="sm" /><span>{{ error }}</span></p>
        </div>
      </PasswordField>
      <div class="acts">
        <button class="btn" type="button" v-busy="busy" @click="emit('close')">{{ m.keep }}</button>
        <button class="btn danger" type="submit" :disabled="!password" v-busy="busy"><Icon name="trash" size="sm" />{{ m.delete }}</button>
      </div>
    </form>
  </ModalDialog>
</template>

<style scoped>
.consequences { margin: 0; padding: 0; list-style: none; display: grid; gap: 8px; font-size: var(--fs-md); color: var(--ink-2); }
.consequences li { display: flex; gap: 8px; }
.consequences .icon { margin-top: 3px; color: var(--ink-3); }
.field-msg .icon { margin-right: 6px; vertical-align: text-bottom; }
.answer-space { align-content: start; }
.delete-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
</style>
