<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { codePoints, failureKind } from '../api.js';
import ExternalLink from '../components/ExternalLink.vue';
import { focusFirstEmptyField } from '../components/main-action.js';
import PasswordField from '../components/PasswordField.vue';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { loadPageCodeOnceLikely } from '../page-code.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { DISPLAY_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './api.js';
import AuthField from './AuthField.vue';
import AuthFrame from './AuthFrame.vue';
import FieldMessage from './FieldMessage.vue';
import { AUTH_MESSAGES, looksLikeEmail, refusedEmail } from './messages.js';
import { afterSignIn } from './redirect.js';
import { useAuth } from './store.js';
import SubmitButton from './SubmitButton.vue';

const FIELDS = ['displayName', 'email', 'password', 'consent'] as const;
type Field = (typeof FIELDS)[number];
type Failure = 'emailTaken' | 'rateLimited' | 'checkFields' | 'unreachable';

const auth = useAuth();
const route = useRoute();
const router = useRouter();
const m = useMessages(AUTH_MESSAGES);

const answers = reactive({ displayName: '', email: '', password: '', consent: false });
const refused = ref<Field[]>([]);
const failure = ref<Failure | null>(null);
const emailTheApiRefused = ref<string | null>(null);
const busy = ref(false);
const form = ref<HTMLFormElement | null>(null);
onMounted(() => focusFirstEmptyField(form.value));

loadPageCodeOnceLikely(
  () => looksLikeEmail(answers.email),
  router,
  () => ({ name: 'onboarding' }),
);

function displayNameProblem(): string | undefined {
  const name = answers.displayName.trim();
  if (!name) return m.value.displayNameRequired;
  return codePoints(name) > DISPLAY_NAME_MAX_LENGTH ? m.value.displayNameTooLong : undefined;
}

function passwordProblem(): string | undefined {
  const length = codePoints(answers.password);
  if (length === 0) return m.value.passwordNeeded;
  if (length < PASSWORD_MIN_LENGTH) return m.value.passwordShort(PASSWORD_MIN_LENGTH - length);
  return length > PASSWORD_MAX_LENGTH ? m.value.passwordTooLong : undefined;
}

const problems = computed<Record<Field, string | undefined>>(() => ({
  displayName: displayNameProblem(),
  email: looksLikeEmail(answers.email) && answers.email !== emailTheApiRefused.value ? undefined : m.value.emailInvalid,
  password: passwordProblem(),
  consent: answers.consent ? undefined : m.value.consentRequired,
}));
const errorOf = (field: Field) => (refused.value.includes(field) ? problems.value[field] : undefined);

const passwordFits = computed(() => problems.value.password === undefined);
const emailTaken = computed(() => failure.value === 'emailTaken');
const signInLink = computed(() => ({ name: 'sign-in', query: route.query.redirect ? { redirect: route.query.redirect } : {} }));

watch(
  () => answers.email,
  () => {
    if (emailTaken.value) failure.value = null;
  },
);

async function refuse(field: Field | null): Promise<void> {
  shake(form.value);
  await nextTick();
  if (field) document.getElementById(`sign-up-${field}`)?.focus();
}

function failureOf(error: unknown): Failure {
  const kind = failureKind(error);
  if (kind === 'conflict') return 'emailTaken';
  if (kind === 'rate_limited') return 'rateLimited';
  if (kind === 'invalid') return 'checkFields';
  console.error('Signing up failed:', error);
  return 'unreachable';
}

async function submit(): Promise<void> {
  if (busy.value) return;
  failure.value = null;
  refused.value = FIELDS.filter((field) => problems.value[field]);
  if (refused.value[0]) return refuse(refused.value[0]);
  busy.value = true;
  try {
    await auth.signUp({ displayName: answers.displayName.trim(), email: answers.email.trim(), password: answers.password, acceptedTerms: true });
    await router.replace(afterSignIn(route.query.redirect));
  } catch (e) {
    if (failureKind(e) === 'invalid' && refusedEmail(e)) {
      emailTheApiRefused.value = answers.email;
      refused.value = ['email'];
      return await refuse('email');
    }
    failure.value = failureOf(e);
    await refuse(failure.value === 'emailTaken' ? 'email' : null);
  } finally {
    busy.value = false;
  }
}

usePageTitle(() => m.value.signUp);
</script>

<template>
  <AuthFrame :title="m.signUp">
    <form ref="form" novalidate :aria-busy="busy" @submit.prevent="submit">
      <AuthField id="sign-up-displayName" v-model="answers.displayName" :label="m.displayName" :error="errorOf('displayName')" autocomplete="nickname" />
      <AuthField id="sign-up-email" v-model="answers.email" :label="m.email" :error="emailTaken ? m.emailTaken : errorOf('email')" :alert="emailTaken" type="email" autocomplete="email">
        <RouterLink v-if="emailTaken" class="link" :to="signInLink">{{ m.signIn }}</RouterLink>
      </AuthField>
      <PasswordField
        id="sign-up-password"
        v-model="answers.password"
        :label="m.password"
        autocomplete="new-password"
        required
        :aria-invalid="errorOf('password') ? 'true' : undefined"
        :aria-describedby="errorOf('password') ? 'sign-up-password-error' : 'sign-up-password-rule'"
      >
        <FieldMessage v-if="errorOf('password')" id="sign-up-password-error" :text="errorOf('password')" />
        <p v-else id="sign-up-password-rule" :class="['hint rule', { met: passwordFits }]" data-test="password-rule">
          <Icon :name="passwordFits ? 'check' : 'info'" size="sm" /><span>{{ m.passwordRule }}<span v-if="passwordFits" class="sr-only"> ({{ m.passwordRuleMet }})</span></span>
        </p>
      </PasswordField>
      <div class="consent">
        <label class="check">
          <input
            id="sign-up-consent"
            v-model="answers.consent"
            type="checkbox"
            required
            :aria-invalid="errorOf('consent') ? 'true' : undefined"
            :aria-describedby="errorOf('consent') ? 'sign-up-consent-error sign-up-consent-detail' : 'sign-up-consent-detail'"
          />
          <span>{{ m.consent }}</span>
        </label>
        <p class="small beside-check">
          <span id="sign-up-consent-detail" class="t2">{{ m.consentDetail }}</span> <ExternalLink class="link" :href="router.resolve({ name: 'privacy' }).href" data-test="privacy-link">{{ m.privacyLink }}</ExternalLink>
        </p>
        <FieldMessage v-if="failure && !emailTaken" id="sign-up-failure" :text="m[failure]" alert />
        <FieldMessage v-else id="sign-up-consent-error" class="beside-check" :text="errorOf('consent')" />
      </div>
      <SubmitButton :busy="busy">{{ m.signUp }}</SubmitButton>
    </form>
    <template #other>
      {{ m.haveAccount }} <RouterLink class="link" :to="signInLink">{{ m.signIn }}</RouterLink>
    </template>
  </AuthFrame>
</template>

<style scoped>
.rule { display: flex; align-items: flex-start; gap: 6px; min-height: 1lh; line-height: 1.4; }
.rule .icon { flex: none; margin-top: 1px; }
.rule.met .icon { color: var(--ok); }
.consent { display: grid; gap: 4px; margin-top: 8px; }
.beside-check { margin-left: 30px; }
</style>
