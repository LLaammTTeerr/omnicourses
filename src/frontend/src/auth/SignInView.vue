<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { failureKind } from '../api.js';
import { focusFirstEmptyField } from '../components/main-action.js';
import PasswordField from '../components/PasswordField.vue';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { loadPageCodeOnceLikely } from '../page-code.js';
import { usePageTitle } from '../page-title.js';
import { isAccountLocked } from './api.js';
import AuthField from './AuthField.vue';
import AuthFrame from './AuthFrame.vue';
import FieldMessage from './FieldMessage.vue';
import { AUTH_MESSAGES, looksLikeEmail, refusedEmail } from './messages.js';
import { afterSignIn } from './redirect.js';
import { useAuth } from './store.js';
import SubmitButton from './SubmitButton.vue';

type Field = 'email' | 'password';
type Failure = 'wrongCredentials' | 'accountLocked' | 'rateLimited' | 'checkFields' | 'unreachable';

const auth = useAuth();
const route = useRoute();
const router = useRouter();
const m = useMessages(AUTH_MESSAGES);

const email = ref('');
const password = ref('');
const refused = ref<Field[]>([]);
const failure = ref<Failure | null>(null);
const emailTheApiRefused = ref<string | null>(null);
const busy = ref(false);
const form = ref<HTMLFormElement | null>(null);
onMounted(() => focusFirstEmptyField(form.value));

const problems = computed(() => ({
  email: looksLikeEmail(email.value) && email.value !== emailTheApiRefused.value ? undefined : m.value.emailInvalid,
  password: password.value ? undefined : m.value.passwordRequired,
}));
const errorOf = (field: Field) => (refused.value.includes(field) ? problems.value[field] : undefined);

async function refuse(field: Field): Promise<void> {
  shake(form.value);
  await nextTick();
  document.getElementById(`sign-in-${field}`)?.focus();
}

function failureOf(error: unknown): Failure {
  const kind = failureKind(error);
  if (kind === 'unauthorized') return 'wrongCredentials';
  if (isAccountLocked(error)) return 'accountLocked';
  if (kind === 'rate_limited') return 'rateLimited';
  if (kind === 'invalid') return 'checkFields';
  console.error('Signing in failed:', error);
  return 'unreachable';
}

loadPageCodeOnceLikely(
  () => looksLikeEmail(email.value),
  router,
  () => afterSignIn(route.query.redirect),
);

async function submit(): Promise<void> {
  if (busy.value) return;
  failure.value = null;
  refused.value = (['email', 'password'] as const).filter((field) => problems.value[field]);
  if (refused.value[0]) return refuse(refused.value[0]);
  busy.value = true;
  try {
    await auth.signIn({ email: email.value.trim(), password: password.value });
    await router.replace(afterSignIn(route.query.redirect));
  } catch (e) {
    if (failureKind(e) === 'invalid' && refusedEmail(e)) {
      emailTheApiRefused.value = email.value;
      refused.value = ['email'];
      return await refuse('email');
    }
    failure.value = failureOf(e);
    password.value = '';
    await refuse('password');
  } finally {
    busy.value = false;
  }
}

usePageTitle(() => m.value.signIn);
</script>

<template>
  <AuthFrame :title="m.signIn">
    <form ref="form" novalidate :aria-busy="busy" @submit.prevent="submit">
      <AuthField id="sign-in-email" v-model="email" :label="m.email" :error="errorOf('email')" type="email" autocomplete="email" />
      <PasswordField
        id="sign-in-password"
        v-model="password"
        :label="m.password"
        autocomplete="current-password"
        required
        :aria-invalid="errorOf('password') ? 'true' : undefined"
        :aria-describedby="errorOf('password') ? 'sign-in-password-error' : failure ? 'sign-in-failure' : undefined"
      >
        <FieldMessage v-if="failure" id="sign-in-failure" :text="m[failure]" alert />
        <FieldMessage v-else id="sign-in-password-error" :text="errorOf('password')" />
      </PasswordField>
      <SubmitButton :busy="busy">{{ m.signIn }}</SubmitButton>
    </form>
    <template #other>
      {{ m.noAccount }} <RouterLink class="link" :to="{ name: 'sign-up', query: route.query.redirect ? { redirect: route.query.redirect } : {} }">{{ m.createAccount }}</RouterLink>
    </template>
  </AuthFrame>
</template>
