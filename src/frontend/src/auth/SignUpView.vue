<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { codePoints, failureKind } from '../api.js';
import ExternalLink from '../components/ExternalLink.vue';
import PasswordField from '../components/PasswordField.vue';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
import { DISPLAY_NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './api.js';
import AuthField from './AuthField.vue';
import AuthFrame from './AuthFrame.vue';
import FieldMessage from './FieldMessage.vue';
import { AUTH_MESSAGES, looksLikeEmail } from './messages.js';
import { passwordStrength, strengthFill } from './password-strength.js';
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
const busy = ref(false);
const form = ref<HTMLFormElement | null>(null);

function displayNameProblem(): string | undefined {
  const name = answers.displayName.trim();
  if (!name) return m.value.displayNameRequired;
  return codePoints(name) > DISPLAY_NAME_MAX_LENGTH ? m.value.displayNameTooLong : undefined;
}

function passwordProblem(): string | undefined {
  const { length } = answers.password;
  if (length === 0) return m.value.passwordRule;
  if (length < PASSWORD_MIN_LENGTH) return m.value.passwordShort(PASSWORD_MIN_LENGTH - length);
  return length > PASSWORD_MAX_LENGTH ? m.value.passwordTooLong : undefined;
}

const problems = computed<Record<Field, string | undefined>>(() => ({
  displayName: displayNameProblem(),
  email: looksLikeEmail(answers.email) ? undefined : m.value.emailInvalid,
  password: passwordProblem(),
  consent: answers.consent ? undefined : m.value.consentRequired,
}));
const errorOf = (field: Field) => (refused.value.includes(field) ? problems.value[field] : undefined);

const passwordText = computed(() => {
  const strength = passwordStrength(answers.password);
  return problems.value.password ?? (strength === 'short' ? '' : m.value.strength[strength]);
});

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
      <AuthField id="sign-up-email" v-model="answers.email" :label="m.email" :error="errorOf('email')" type="email" autocomplete="email" />
      <PasswordField
        id="sign-up-password"
        v-model="answers.password"
        :label="m.password"
        autocomplete="new-password"
        required
        :aria-invalid="errorOf('password') ? 'true' : undefined"
        aria-describedby="sign-up-password-strength"
      >
        <div class="password-state">
          <p id="sign-up-password-strength" :class="errorOf('password') ? 'field-msg' : 'hint'" data-test="strength">{{ passwordText }}</p>
          <span v-show="answers.password" class="meter" aria-hidden="true"><i :style="{ width: `${strengthFill(answers.password) * 100}%` }" /></span>
        </div>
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
          <span><b>{{ m.consent }}</b><span id="sign-up-consent-detail" class="small t2">{{ m.consentDetail }}</span></span>
        </label>
        <p class="small beside-check">
          <ExternalLink class="link" :href="router.resolve({ name: 'privacy' }).href" data-test="privacy-link">{{ m.privacyLink }}</ExternalLink>
        </p>
        <div class="last-messages">
          <FieldMessage id="sign-up-consent-error" class="beside-check" :text="errorOf('consent')" />
          <div class="form-msg">
            <p v-if="failure" class="callout bad small" role="alert" data-test="failure">
              <Icon name="alert" size="sm" />
              <span>
                {{ m[failure] }}
                <RouterLink v-if="failure === 'emailTaken'" class="link" :to="{ name: 'sign-in', query: route.query.redirect ? { redirect: route.query.redirect } : {} }">{{ m.signIn }}</RouterLink>
              </span>
            </p>
          </div>
        </div>
      </div>
      <SubmitButton :busy="busy">{{ m.signUp }}</SubmitButton>
    </form>
    <template #other>
      {{ m.haveAccount }} <RouterLink class="link" :to="{ name: 'sign-in', query: route.query.redirect ? { redirect: route.query.redirect } : {} }">{{ m.signIn }}</RouterLink>
    </template>
  </AuthFrame>
</template>

<style scoped>
.password-state { display: grid; grid-template-columns: minmax(0, 1fr) 96px; align-items: center; gap: 12px; height: 20px; }
.password-state .hint { line-height: 1.4; }
.password-state .meter > i { background: var(--ink-2); }
.consent { margin-top: 8px; }
.consent .last-messages { margin-top: 6px; }
.check b, #sign-up-consent-detail { display: block; }
.beside-check { margin: 4px 0 0 30px; }
</style>
