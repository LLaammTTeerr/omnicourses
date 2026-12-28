<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { vBusy } from '../components/busy.js';
import { focusDialogOpener, runThenFocus } from '../focus.js';
import { onBeforeRouteLeave, RouterLink, useRoute, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { fetchAudit } from '../audit/api.js';
import { readyAudit } from '../audit/present.js';
import { useAuth } from '../auth/store.js';
import { formatDate, useLocale, useMessages } from '../locale.js';
import GoalFields from '../onboarding/GoalFields.vue';
import { usePageTitle } from '../page-title.js';
import LoadSwap from '../components/LoadSwap.vue';
import ModalDialog from '../components/ModalDialog.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import Icon from '../shell/Icon.vue';
import { termName, vietnamDate } from '../terms.js';
import { fitPlanName, isPlanLimit, nameTypedForGenerator } from './actions.js';
import { createPlan, fetchPlan, savePlacements } from './api.js';
import GeneratedPlanPreview from './GeneratedPlanPreview.vue';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { generatedPlanBody, generatedTerms, useGenerator } from './generator.js';
import { rememberLastPlan } from './last-plan.js';
import { isLocked } from './lock.js';
import PlanNameDialog from './PlanNameDialog.vue';

const HTTP_CONFLICT = 409;

const m = useMessages(GENERATOR_MESSAGES);
const locale = useLocale();
const router = useRouter();
const route = useRoute();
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
const typedName = nameTypedForGenerator(router);

const fromPlanId = computed(() => (typeof route.query.plan === 'string' ? route.query.plan : null));
const target = useAsyncLoad('the plan to fill', async () => (fromPlanId.value ? fetchPlan(fromPlanId.value) : null), fromPlanId);
const placedInTarget = computed(() => target.data.value?.terms.reduce((sum, { placements }) => sum + placements.length, 0) ?? 0);
const fillable = computed(() => {
  const found = target.data.value;
  const made = preview.value;
  if (!found || !made || isLocked(found.id)) return null;
  return found.curriculum.programCode === made.programCode && found.curriculum.cohortYear === made.cohortYear ? found : null;
});
const replacing = ref(false);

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
  initialName.value = typedName || fitPlanName(m.value.name(formatDate(vietnamDate(new Date()), locale.lang)));
  saveError.value = null;
  naming.value = true;
}

async function saveAndOpen(write: () => Promise<{ id: string }>, refusal: (error: unknown) => string | null): Promise<void> {
  if (saving.value || savedPlanId.value) return;
  saving.value = true;
  saveError.value = null;
  let id: string;
  try {
    id = (await write()).id;
  } catch (error) {
    saveError.value = refusal(error) ?? (reportFailure('Saving the generated plan', error) ? m.value.saveFailed : null);
    return;
  } finally {
    saving.value = false;
  }
  if (!auth.signedIn) return;
  savedPlanId.value = id;
  naming.value = false;
  replacing.value = false;
  rememberLastPlan(id);
  await router.push({ name: 'plan', params: { id } }).catch((error) => reportFailure('Opening the saved plan', error));
}

async function save(name: string): Promise<void> {
  const made = preview.value;
  if (made) await saveAndOpen(() => createPlan(generatedPlanBody(made, name)), (error) => (isPlanLimit(error) ? m.value.planLimit : null));
}

function askReplace(event: MouseEvent): void {
  if (saving.value || savedPlanId.value) return;
  if (placedInTarget.value === 0) {
    void fill();
    return;
  }
  focusDialogOpener(event);
  saveError.value = null;
  replacing.value = true;
}

async function fill(): Promise<void> {
  const into = fillable.value;
  const made = preview.value;
  if (!into || !made) return;
  await saveAndOpen(() => savePlacements(into.id, generatedTerms(made), into.updatedAt), (error) => {
    if (statusOf(error) !== HTTP_CONFLICT) return null;
    void target.reload();
    return m.value.targetChanged;
  });
}
</script>

<template>
  <div class="page generator-page">
    <header class="page-head">
      <div>
        <RouterLink class="back-link" :to="fromPlanId ? { name: 'plan', params: { id: fromPlanId } } : { name: 'plan-list' }" data-test="generator-back"><Icon name="left" size="sm" />{{ target.data.value?.name ?? m.allPlans }}</RouterLink>
        <h1 ref="heading" tabindex="-1">{{ m.heading }}</h1>
      </div>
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
          <RouterLink v-if="savedPlanId" class="btn primary" data-main-action :to="{ name: 'plan', params: { id: savedPlanId } }">{{ m.openSaved }}</RouterLink>
          <template v-else>
            <button class="btn" type="button" v-busy="saving" @click="changeGoal">{{ m.changeGoal }}</button>
            <button :class="['btn', fillable ? 'action' : 'primary']" type="button" v-busy="saving" :data-main-action="fillable ? undefined : ''" data-test="save-generated" @click="openNameDialog">{{ fromPlanId ? m.saveAsNew : m.save }}</button>
            <button v-if="fillable" class="btn primary" type="button" v-busy="saving" data-main-action data-test="fill-plan" @click="askReplace">{{ placedInTarget ? m.replace : m.fill }}</button>
          </template>
        </template>
      </GeneratedPlanPreview>
      <PlanNameDialog :open="naming" :title="m.saveTitle" :submit="m.save" :initial="initialName" :busy="saving" :error="saveError" @save="save" @close="naming = false" />
      <p v-if="saveError && !naming && !replacing" class="callout bad" role="alert" data-test="fill-failed"><Icon name="alert" size="sm" /><span>{{ saveError }}</span></p>
      <ModalDialog role="alertdialog" :open="replacing" labelledby="replace-plan-title" describedby="replace-plan-body" :title="m.replaceTitle(target.data.value?.name ?? '')" :busy="saving" data-test="replace-dialog" @close="replacing = false">
        <p id="replace-plan-body">{{ m.replaceBody(placedInTarget) }}</p>
        <p v-if="saveError" class="callout bad" role="alert"><Icon name="alert" size="sm" /><span>{{ saveError }}</span></p>
        <div class="acts">
          <button class="btn" type="button" autofocus v-busy="saving" @click="replacing = false">{{ m.keepPlan }}</button>
          <button class="btn danger" type="button" v-busy="saving" data-test="confirm-replace" @click="fill">{{ m.replaceConfirm }}</button>
        </div>
      </ModalDialog>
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
          <button v-if="planning" ref="cancelButton" type="button" class="btn" data-test="generator-cancel" @click="cancelPlanning">{{ m.cancel }}</button>
          <button type="submit" class="btn primary" data-main-action v-busy="planning"><Icon :name="planning ? 'refresh' : 'flag'" size="sm" :class="{ spin: planning }" />{{ m.plan }}</button>
        </div>
        <StatusRegion class="sr-only">
          <p v-if="planning" aria-busy="true" data-test="generator-planning">{{ m.planning }}</p>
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
.back-link { display: inline-flex; align-items: center; gap: 4px; margin-bottom: 4px; font-weight: 600; font-size: var(--fs-sm); color: var(--ink-2); text-decoration: none; }
@media (hover: hover) { .back-link:hover { color: var(--ink); } }
.callout .btn { margin-top: 12px; }
</style>
