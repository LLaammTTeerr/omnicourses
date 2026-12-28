<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { focusDialogOpener, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, RouterLink, useRouter } from 'vue-router';
import { HttpError } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { fetchAudit } from '../audit/api.js';
import { readyAudit } from '../audit/present.js';
import { useAuth } from '../auth/store.js';
import { formatDate, useLocale, useMessages } from '../locale.js';
import GoalFields from '../onboarding/GoalFields.vue';
import { usePageTitle } from '../page-title.js';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import Icon from '../shell/Icon.vue';
import { termName, vietnamDate } from '../terms.js';
import { fitPlanName } from './actions.js';
import { createPlan } from './api.js';
import GeneratedPlanPreview from './GeneratedPlanPreview.vue';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { generatedPlanBody, useGenerator } from './generator.js';
import { rememberLastPlan } from './last-plan.js';
import PlanNameDialog from './PlanNameDialog.vue';

const m = useMessages(GENERATOR_MESSAGES);
const locale = useLocale();
const router = useRouter();
const auth = useAuth();
const { answers, draft, failure, planning, preview, submitted, submit, cancel } = useGenerator(() => m.value);
const loaded = computed(() => answers.status.value === 'loaded');
const clearedTarget = computed(() => draft.graduation ? null : answers.data.value?.clearedTarget);
const audit = useAsyncLoad('the transcript status for the plan generator', () => loaded.value ? fetchAudit() : Promise.resolve(null), loaded);
const noTranscript = computed(() => readyAudit(audit.data.value)?.terms.length === 0);
const validation = computed(() => failure.value?.kind === 'validation' ? failure.value : null);
const unavailable = computed(() => failure.value?.kind === 'unavailable' ? failure.value.code : null);
const form = ref<HTMLFormElement | null>(null);
const errorNotice = ref<HTMLElement | null>(null);
const previewHeading = ref<InstanceType<typeof GeneratedPlanPreview> | null>(null);
const heading = ref<HTMLHeadingElement | null>(null);
const cancelButton = ref<HTMLButtonElement | null>(null);
const naming = ref(false);
const initialName = ref('');
const saving = ref(false);
const savedPlanId = ref<string | null>(null);
const saveError = ref<string | null>(null);

usePageTitle(() => m.value.heading);
onBeforeRouteLeave(() => !saving.value || !auth.signedIn);

const invalidInput = () => form.value?.querySelector<HTMLElement>('[aria-invalid="true"]');
const focusForm = () => form.value?.querySelector<HTMLElement>('#generator-graduation')?.focus();

watch([() => failure.value?.kind, answers.status], ([kind, status]) => {
  if (!kind && status !== 'failed') return;
  const invalid = kind === 'validation' ? invalidInput() : null;
  (invalid ?? errorNotice.value)?.focus();
}, { flush: 'post' });
watch(preview, (value) => { if (value) previewHeading.value?.focus(); }, { flush: 'post' });

function plan(): void {
  if (!submit()) invalidInput()?.focus();
}

const retryPlan = runThenFocus(plan, cancelButton);
const retryAnswers = runThenFocus(answers.reload, heading);

async function changeGoal(): Promise<void> {
  preview.value = null;
  await nextTick();
  focusForm();
}

async function cancelPlanning(): Promise<void> {
  cancel();
  await nextTick();
  focusForm();
}

function openNameDialog(event: MouseEvent): void {
  if (saving.value || savedPlanId.value) return;
  focusDialogOpener(event);
  initialName.value = fitPlanName(m.value.name(formatDate(vietnamDate(new Date()), locale.lang)));
  saveError.value = null;
  naming.value = true;
}

async function save(name: string): Promise<void> {
  if (saving.value || savedPlanId.value || !preview.value) return;
  const body = generatedPlanBody(preview.value, name);
  saving.value = true;
  saveError.value = null;
  let id: string;
  try {
    id = (await createPlan(body)).id;
  } catch (error) {
    if (error instanceof HttpError && error.code === 'plan_limit_reached') saveError.value = m.value.planLimit;
    else if (reportFailure('Saving the generated plan', error)) saveError.value = m.value.saveFailed;
    return;
  } finally {
    saving.value = false;
  }
  if (!auth.signedIn) return;
  savedPlanId.value = id;
  naming.value = false;
  rememberLastPlan(id);
  await router.push({ name: 'plan', params: { id } }).catch((error) => reportFailure('Opening the saved plan', error));
}
</script>

<template>
  <div class="page generator-page">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.heading }}</h1>
    </header>

    <div v-if="loaded && noTranscript && !unavailable" class="callout info" role="note" data-test="generator-no-transcript">
      <Icon name="file" />
      <div>
        <p>{{ m.noTranscript }}</p>
        <RouterLink class="btn sm" :to="{ name: 'transcript' }">{{ m.enterTranscript }}</RouterLink>
      </div>
    </div>

    <LoadSwap v-if="answers.status.value === 'loading'" status="loading" :failed-text="m.loadFailed">
      <template #skeleton><div class="form-skeleton"><Skeleton shape="block" height="320px" /></div></template>
    </LoadSwap>
    <div v-else-if="answers.status.value === 'failed'" ref="errorNotice" class="callout bad" role="alert" tabindex="-1" data-test="generator-load-failed">
      <Icon name="alert" />
      <div>
        <p>{{ m.loadFailed }}</p>
        <button type="button" class="btn sm" @click="retryAnswers">{{ m.retry }}</button>
      </div>
    </div>
    <div v-else-if="unavailable" ref="errorNotice" class="callout warn" role="alert" tabindex="-1" :data-test="unavailable">
      <Icon name="info" />
      <div>
        <p>{{ m.unavailable[unavailable] }}</p>
        <RouterLink v-if="unavailable === 'onboarding_required'" class="btn sm" :to="{ name: 'onboarding' }">{{ m.finishOnboarding }}</RouterLink>
      </div>
    </div>
    <template v-else-if="preview && submitted">
      <GeneratedPlanPreview ref="previewHeading" :plan="preview" :goal="submitted" :audit="readyAudit(audit.data.value)">
        <template #actions>
          <RouterLink v-if="savedPlanId" class="btn primary" :to="{ name: 'plan', params: { id: savedPlanId } }">{{ m.openSaved }}</RouterLink>
          <template v-else>
            <button class="btn" type="button" :disabled="saving" @click="changeGoal">{{ m.changeGoal }}</button>
            <button class="btn primary" type="button" :disabled="saving" @click="openNameDialog">{{ m.save }}</button>
          </template>
        </template>
      </GeneratedPlanPreview>
      <PlanNameDialog :open="naming" :title="m.saveTitle" :submit="m.save" :initial="initialName" :busy="saving" :error="saveError" @save="save" @close="naming = false" />
    </template>
    <template v-else-if="loaded">
      <p v-if="clearedTarget" class="callout info" role="note" data-test="generator-target-cleared">
        <Icon name="info" /><span>{{ m.targetCleared(termName(clearedTarget, locale.lang)) }}</span>
      </p>
      <div v-if="failure?.kind === 'retry'" ref="errorNotice" class="callout bad" role="alert" tabindex="-1" data-test="generator-failed">
        <Icon name="alert" />
        <div>
          <p>{{ m.failed }}</p>
          <button type="button" class="btn sm" @click="retryPlan">{{ m.retry }}</button>
        </div>
      </div>
      <div v-if="validation?.other.length" ref="errorNotice" class="callout bad" role="alert" tabindex="-1" data-test="generator-validation">
        <Icon name="alert" />
        <div><p v-for="(message, index) in validation.other" :key="index">{{ message }}</p></div>
      </div>
      <form ref="form" class="card generator-form stack" novalidate @submit.prevent="plan">
        <fieldset :disabled="planning">
          <GoalFields id-prefix="generator" v-model:graduation="draft.graduation" v-model:credits="draft.credits" v-model:internship="draft.internship" :errors="validation?.fields" />
        </fieldset>
        <div class="form-acts">
          <button type="submit" class="btn primary" :disabled="planning">{{ m.plan }}</button>
          <button v-if="planning" ref="cancelButton" type="button" class="btn" data-test="generator-cancel" @click="cancelPlanning">{{ m.cancel }}</button>
        </div>
        <StatusRegion>
          <p v-if="planning" class="planning" aria-busy="true" data-test="generator-planning"><Icon name="refresh" size="sm" class="spin" />{{ m.planning }}</p>
        </StatusRegion>
      </form>
    </template>
  </div>
</template>

<style scoped>
.generator-form, .form-skeleton { width: 100%; max-width: 620px; }
.generator-form { display: grid; gap: 22px; padding: 22px; }
.generator-form fieldset { border: 0; margin: 0; padding: 0; min-inline-size: 0; }
.form-acts { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.planning { display: flex; align-items: center; gap: 8px; margin: 0; font-size: var(--fs-md); color: var(--ink-2); }
.callout .btn { margin-top: 12px; }
</style>
