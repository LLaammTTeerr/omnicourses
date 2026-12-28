<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { afterSignIn } from '../auth/redirect.js';
import { useAuth } from '../auth/store.js';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { runThenFocus } from '../focus.js';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import { usePageTitle } from '../page-title.js';
import BrandLink from '../shell/BrandLink.vue';
import Icon from '../shell/Icon.vue';
import LangButton from '../shell/LangButton.vue';
import { CONTENT_ID } from '../shell/skip.js';
import ThemeButton from '../shell/ThemeButton.vue';
import { useToast } from '../shell/toast.js';
import { creditsProblem, resumeStep, STEPS, useAnswerForm, type AnswerField, type Step } from './answers.js';
import GoalFields from './GoalFields.vue';
import { ONBOARDING_MESSAGES } from './messages.js';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const m = useMessages(ONBOARDING_MESSAGES);

const step = ref<Step>('program');
const position = computed(() => STEPS.indexOf(step.value));
const travel = ref<'forward' | 'back'>('forward');
const { status, reload, program, cohort, goal, choices, cohorts, programName, saving, saveFailed, finishedElsewhere, apiErrors, goalErrors, otherErrors, save } = useAnswerForm((answers) => {
  step.value = resumeStep(answers);
});
const offered = computed(() => choices.value.filter((choice) => choice.offered));
const notOffered = computed(() => choices.value.filter((choice) => !choice.offered));

const notListed = ref(false);
const yearNotListed = ref(false);
const deadEnd = computed(() => {
  if (step.value === 'program' && offered.value.length === 0) return m.value.noProgramOffered;
  if (step.value === 'program' && notListed.value) return m.value.notListedNote;
  return step.value === 'cohort' && yearNotListed.value ? m.value.yearNotListedNote : null;
});

function pickProgram(code: string): void {
  if (program.value !== code) yearNotListed.value = false;
  program.value = code;
  notListed.value = false;
  if (cohort.value !== null && !cohorts.value.includes(cohort.value)) cohort.value = null;
  missing.value = null;
}

function pickNotListed(): void {
  program.value = null;
  notListed.value = true;
  missing.value = null;
}

function pickCohort(year: number): void {
  cohort.value = year;
  yearNotListed.value = false;
  missing.value = null;
}

function pickYearNotListed(): void {
  cohort.value = null;
  yearNotListed.value = true;
  missing.value = null;
}

const auth = useAuth();
async function signOut(): Promise<void> {
  await router.push({ name: 'home' });
  await auth.signOut();
}

const missing = ref<'program' | 'cohort' | null>(null);

const form = ref<HTMLFormElement | null>(null);
const heading = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);

const retry = runThenFocus(reload, content);
async function show(next: Step): Promise<void> {
  travel.value = STEPS.indexOf(next) < position.value ? 'back' : 'forward';
  step.value = next;
  notListed.value = false;
  yearNotListed.value = false;
  missing.value = null;
  await nextTick();
  heading.value?.focus();
}

function refuse(unanswered: 'program' | 'cohort'): void {
  missing.value = unanswered;
  shake(form.value);
  form.value?.querySelector<HTMLElement>('input[type="radio"]')?.focus();
}

async function leave(): Promise<void> {
  await router.replace(afterSignIn(route.query.redirect));
}

async function onNext(): Promise<void> {
  if (saving.value || deadEnd.value) return;
  if (step.value === 'program' && program.value === null) return refuse('program');
  if (step.value === 'cohort' && cohort.value === null) return refuse('cohort');
  missing.value = null;
  if (step.value === 'program') return show('cohort');
  if (step.value === 'load' && creditsProblem(goal.credits)) {
    shake(form.value);
    document.getElementById('onboarding-credits')?.focus();
    return;
  }
  const last = position.value === STEPS.length - 1;
  if (!(await save(last))) return finishedElsewhere.value ? leave() : showRejected();
  if (!last) return show(STEPS[position.value + 1]!);
  toast.show(m.value.finished);
  await leave();
}

const STEP_OF: Record<AnswerField, Step> = { program: 'program', cohort: 'cohort', finished: 'program', targetGraduationTerm: 'graduation', creditsPerTerm: 'load', internshipTerm: 'graduation' };
async function showRejected(): Promise<void> {
  const steps = (Object.keys(apiErrors.value) as AnswerField[]).map((field) => STEP_OF[field]);
  const first = STEPS.find((name) => steps.includes(name));
  if (first && !steps.includes(step.value)) await show(first);
  shake(form.value);
}

usePageTitle(() => m.value.title);
</script>

<template>
  <div class="wizard">
    <div class="wizard-top">
      <BrandLink :to="{ name: 'home' }" />
      <div class="wizard-tools">
        <ThemeButton icon-only class="btn sm ghost icon-only" />
        <LangButton short class="btn sm ghost" />
        <RouterLink class="btn sm ghost" :to="{ name: 'home' }" data-test="later">{{ m.later }}</RouterLink>
      </div>
    </div>

    <div :id="CONTENT_ID" ref="content" class="wizard-body card" tabindex="-1">
      <h1 v-if="status !== 'loaded'" class="sr-only">{{ m.title }}</h1>
      <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
        <template #skeleton>
          <div class="wizard-step">
            <Skeleton shape="block" height="20px" />
            <div class="step-panel">
              <Skeleton shape="block" width="60%" height="36px" />
              <Skeleton shape="block" height="60px" />
              <Skeleton shape="block" height="60px" />
            </div>
            <div class="wizard-nav"><Skeleton class="next" shape="block" width="120px" height="40px" /></div>
          </div>
        </template>

        <form ref="form" class="wizard-step" novalidate :aria-busy="saving" @submit.prevent="onNext">
          <div class="progress">
            <span data-test="eyebrow">{{ m.step(position + 1, STEPS.length) }}</span>
            <span class="marks" aria-hidden="true"><i v-for="(name, i) in STEPS" :key="name" :class="{ reached: i <= position }" /></span>
          </div>

          <div class="steps">
            <Transition name="swap">
              <div :key="step" :class="['step-panel', travel, ]">
                <h1 id="question" ref="heading" tabindex="-1">{{ m.headings[step] }}</h1>

                <template v-if="step === 'program'">
                  <div v-if="offered.length" class="options" role="radiogroup" aria-labelledby="question" :aria-describedby="missing ? 'missing' : undefined">
                    <label v-for="choice in offered" :key="choice.code" class="opt radio press" :data-test="`program-${choice.code}`">
                      <input type="radio" name="onboarding-program" :checked="program === choice.code" @change="pickProgram(choice.code)" />
                      <span><b>{{ programName(choice) }}</b><small>{{ choice.code }}</small></span>
                    </label>
                    <label class="opt radio press" data-test="not-listed-choice">
                      <input type="radio" name="onboarding-program" :checked="notListed" @change="pickNotListed" />
                      <b>{{ m.programNotListed }}</b>
                    </label>
                  </div>
                  <details v-if="deadEnd && notOffered.length" class="not-offered" data-test="not-offered">
                    <summary><Icon name="chev" size="sm" />{{ m.otherPrograms(notOffered.length) }}</summary>
                    <ul>
                      <li v-for="choice in notOffered" :key="choice.code">{{ programName(choice) }} <span class="t3">· {{ choice.code }}</span></li>
                    </ul>
                  </details>
                </template>

                <div v-else-if="step === 'cohort'" class="options" role="radiogroup" aria-labelledby="question" :aria-describedby="missing ? 'missing' : undefined">
                  <label v-for="year in cohorts" :key="year" class="opt radio press" :data-test="`cohort-${year}`">
                    <input type="radio" name="onboarding-cohort" :checked="cohort === year" @change="pickCohort(year)" />
                    <b>{{ year }}</b>
                  </label>
                  <label class="opt radio press" data-test="year-not-listed-choice">
                    <input type="radio" name="onboarding-cohort" :checked="yearNotListed" @change="pickYearNotListed" />
                    <b>{{ m.yearNotListed }}</b>
                  </label>
                </div>

                <GoalFields
                  v-else
                  v-model:graduation="goal.graduation"
                  v-model:credits="goal.credits"
                  v-model:internship="goal.internship"
                  id-prefix="onboarding"
                  :fields="step === 'graduation' ? ['graduation', 'internship'] : ['credits']"
                  :labelled-by-heading="step === 'load'"
                  :errors="goalErrors"
                  errors-lang="en"
                />
              </div>
            </Transition>
          </div>

          <div class="form-msg">
            <StatusRegion>
              <p v-if="deadEnd" class="callout info small" data-test="not-listed"><Icon name="info" size="sm" /><span><span data-test="program-note">{{ deadEnd }}</span> <button v-if="position > 0" class="link" type="button" data-test="sign-out" @click="signOut">{{ m.signOut }}</button></span></p>
            </StatusRegion>
            <p v-if="missing" id="missing" class="callout bad small" role="alert"><Icon name="alert" size="sm" /><span>{{ missing === 'program' ? m.pickProgram : m.pickCohort }}</span></p>
            <div v-else-if="otherErrors.length && !deadEnd" class="callout bad small" role="alert" data-test="rejected">
              <Icon name="alert" size="sm" />
              <div><p>{{ m.rejected }}</p><p v-for="error in otherErrors" :key="error" lang="en">{{ error }}</p></div>
            </div>
            <p v-else-if="saveFailed && !deadEnd" class="callout bad small" role="alert" data-test="save-failed"><Icon name="alert" size="sm" /><span>{{ m.saveFailed }}</span></p>
          </div>

          <div class="wizard-nav">
            <button v-if="position > 0" class="btn" type="button" data-test="back" @click="show(STEPS[position - 1]!)"><Icon name="left" size="sm" />{{ m.back }}</button>
            <button v-else-if="deadEnd" class="btn ghost" type="button" data-test="sign-out" @click="signOut"><Icon name="logout" size="sm" />{{ m.signOut }}</button>
            <RouterLink v-if="deadEnd" class="btn primary next" :to="{ name: 'guides' }" data-test="way-out">{{ m.guides }}</RouterLink>
            <button v-else class="btn primary next" type="submit" :aria-disabled="saving ? 'true' : undefined">
              {{ position === STEPS.length - 1 ? m.finish : m.next }}<Icon :name="position === STEPS.length - 1 ? 'check' : 'right'" size="sm" />
            </button>
          </div>
        </form>
      </LoadSwap>
    </div>
  </div>
</template>

<style scoped>
.wizard { min-height: 100vh; display: grid; align-content: start; padding: 16px 16px 48px; }
.wizard-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; width: min(860px, 100%); margin: 0 auto; }
.wizard-tools { display: flex; gap: 8px; align-items: center; }
.wizard-body { width: min(560px, 100%); margin: clamp(22px, 6vh, 48px) auto 0; }
.wizard-body:focus { outline: none; }
.wizard-step { display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto 1fr; gap: 16px; min-height: 424px; }
.progress { display: flex; align-items: center; gap: 12px; font-size: var(--fs-sm); font-weight: 600; color: var(--ink-2); white-space: nowrap; }
.marks { flex: 1; display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; }
.marks i { height: 4px; border-radius: var(--r-pill); background: var(--surface-3); transition: background-color var(--dur-medium) var(--ease-out); }
.marks .reached { background: var(--info); }
.steps { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
.step-panel { grid-area: 1 / 1; display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; }
.step-panel.forward { --travel: 16px; }
.step-panel.back { --travel: -16px; }
.step-panel.swap-enter-active { transition: opacity var(--dur-medium) var(--ease-out), filter var(--dur-medium) var(--ease-out), transform var(--dur-medium) var(--ease-out); }
.step-panel.swap-leave-active { pointer-events: none; transition: opacity var(--dur-press) var(--ease-out), filter var(--dur-press) var(--ease-out), transform var(--dur-press) var(--ease-out); }
.step-panel.swap-enter-from { transform: translateX(var(--travel)); }
.step-panel.swap-leave-to { transform: translateX(calc(var(--travel) * -1)); }
h1:focus { outline: none; }
.options { display: grid; gap: 8px; }
.opt { min-height: 56px; padding: 12px 16px; border: 1px solid var(--edge-strong); border-radius: var(--r-sm); background: var(--surface); }
label.opt { align-items: center; gap: 12px; font-size: var(--fs-body); }
.opt input { margin: 0; }
.opt b { font-weight: 600; }
.opt small { display: block; color: var(--ink-2); font-size: var(--fs-sm); }
.opt:has(input:checked) { background: var(--hi); border-color: var(--info); }
@media (hover: hover) {
  .opt:hover:not(:has(input:checked)) { background: var(--surface-2); }
}
.not-offered { font-size: var(--fs-md); color: var(--ink-2); }
.not-offered summary { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; list-style: none; }
.not-offered summary::-webkit-details-marker { display: none; }
.not-offered summary .icon { transition: transform var(--dur-small) var(--ease-move); }
.not-offered[open] summary .icon { transform: rotate(90deg); }
.not-offered ul { margin: 8px 0 0; padding: 0 0 0 24px; list-style: none; display: grid; gap: 4px; }
.form-msg .callout { padding: 12px 14px; }
.wizard-nav { display: flex; justify-content: space-between; gap: 12px; }
.wizard-nav .next { margin-left: auto; min-width: 120px; }
@media (max-width: 620px) {
  .wizard-step { min-height: 452px; }
}
@media (max-width: 420px) {
  .wizard-top :deep(.brand .name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
@media (forced-colors: active) {
  .opt:has(input:checked) { forced-color-adjust: none; background: Highlight; color: HighlightText; border-color: Highlight; }
  .opt:has(input:checked) small { color: HighlightText; }
}
</style>
