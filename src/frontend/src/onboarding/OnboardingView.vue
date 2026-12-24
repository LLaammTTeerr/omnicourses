<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { runThenFocus } from '../focus.js';
import { useRoute, useRouter } from 'vue-router';
import { afterSignIn } from '../auth/redirect.js';
import { useAuth } from '../auth/store.js';
import { groupClass } from '../groups.js';
import { useMessages } from '../locale.js';
import { usePageTitle } from '../page-title.js';
import BrandLink from '../shell/BrandLink.vue';
import StatusRegion from '../components/StatusRegion.vue';
import Icon from '../shell/Icon.vue';
import LangButton from '../shell/LangButton.vue';
import { CONTENT_ID } from '../shell/skip.js';
import ThemeButton from '../shell/ThemeButton.vue';
import { useToast } from '../shell/toast.js';
import { creditsProblem, resumeStep, STEPS, useAnswerForm, type AnswerField, type Step } from './answers.js';
import GoalFields from './GoalFields.vue';
import { ONBOARDING_MESSAGES } from './messages.js';
import { useOnboarding } from './store.js';

const route = useRoute();
const router = useRouter();
const toast = useToast();
const m = useMessages(ONBOARDING_MESSAGES);

const step = ref<Step>('program');
const position = computed(() => STEPS.indexOf(step.value));
const { status, reload, program, cohort, goal, choices, cohorts, programName, saving, saveFailed, apiErrors, goalErrors, otherErrors, save } = useAnswerForm((answers) => {
  step.value = resumeStep(answers);
});
const offered = computed(() => choices.value.filter((choice) => choice.offered));
const notOffered = computed(() => choices.value.filter((choice) => !choice.offered));

const notListed = ref(false);

function pickProgram(code: string): void {
  program.value = code;
  notListed.value = false;
  if (cohort.value !== null && !cohorts.value.includes(cohort.value)) cohort.value = null;
  missing.value = null;
}

function pickCohort(year: number): void {
  cohort.value = year;
  notListed.value = false;
  missing.value = null;
}

function pickNotListed(): void {
  if (step.value === 'program') program.value = null;
  else cohort.value = null;
  notListed.value = true;
  missing.value = null;
}

const auth = useAuth();
async function signOut(): Promise<void> {
  await router.push({ name: 'home' });
  await auth.signOut();
}

const missing = ref<'program' | 'cohort' | null>(null);

const heading = ref<HTMLElement | null>(null);
const content = ref<HTMLElement | null>(null);

const retry = runThenFocus(reload, content);
async function show(next: Step): Promise<void> {
  step.value = next;
  notListed.value = false;
  missing.value = null;
  await nextTick();
  heading.value?.focus();
}

const onboarding = useOnboarding();
const setupStillUnfinished = async () => !(await onboarding.load({ fresh: true })).finished;

async function leave(): Promise<void> {
  await router.replace(afterSignIn(route.query.redirect));
}

async function onNext(): Promise<void> {
  if (step.value === 'program' && program.value === null) return void (missing.value = 'program');
  if (step.value === 'cohort' && cohort.value === null) return void (missing.value = 'cohort');
  missing.value = null;
  if (step.value === 'program') return show('cohort');
  if (step.value === 'load' && creditsProblem(goal.credits)) return;
  const last = position.value === STEPS.length - 1;
  if (!(await save(last, last ? undefined : setupStillUnfinished))) return onboarding.finished ? leave() : showRejected();
  if (!last) return show(STEPS[position.value + 1]!);
  toast.show(m.value.finished);
  await leave();
}

const STEP_OF: Record<AnswerField, Step> = { program: 'program', cohort: 'cohort', finished: 'program', targetGraduationTerm: 'graduation', creditsPerTerm: 'load', internshipTerm: 'load' };
function showRejected(): Promise<void> | void {
  const steps = (Object.keys(apiErrors.value) as AnswerField[]).map((field) => STEP_OF[field]);
  const first = STEPS.find((name) => steps.includes(name));
  if (first && !steps.includes(step.value)) return show(first);
}

const goalFields = computed(() => (step.value === 'graduation' ? (['graduation'] as const) : (['credits', 'internship'] as const)));

usePageTitle(() => m.value.title);
</script>

<template>
  <div class="wizard">
    <div class="wizard-top">
      <BrandLink :to="{ name: 'home' }" />
      <ol class="dots" :aria-label="m.steps">
        <li v-for="(name, i) in STEPS" :key="name" :class="{ on: name === step, done: i < position }">
          <span class="sr-only">{{ m.stepNames[name] }}</span>
        </li>
      </ol>
      <div class="wizard-tools">
        <ThemeButton icon-only class="btn sm ghost icon-only" />
        <LangButton short class="btn sm ghost" />
        <RouterLink class="btn sm ghost" :to="{ name: 'home' }" data-test="later">{{ m.later }}</RouterLink>
      </div>
    </div>

    <div :id="CONTENT_ID" ref="content" class="wizard-body" tabindex="-1">
      <p v-if="status === 'loading'" class="t3">{{ m.loading }}</p>
      <div v-else-if="status === 'failed'" class="callout bad" role="alert">
        <Icon name="alert" />
        <div>
          <p>{{ m.loadFailed }}</p>
          <button class="btn sm" type="button" @click="retry">{{ m.retry }}</button>
        </div>
      </div>

      <form v-else class="stack wizard-step" novalidate @submit.prevent="onNext">
        <div>
          <p class="eyebrow" data-test="eyebrow">{{ m.step(position + 1, STEPS.length, m.stepNames[step]) }}</p>
          <h1 id="question" ref="heading" class="q" tabindex="-1">{{ m.questions[step] }}</h1>
        </div>

        <template v-if="step === 'program' || step === 'cohort'">
          <div class="options" role="group" aria-labelledby="question" :aria-describedby="missing === step ? 'missing' : undefined">
            <template v-if="step === 'program'">
              <button
                v-for="choice in offered"
                :key="choice.code"
                type="button"
                :class="['opt', groupClass('core')]"
                :aria-pressed="program === choice.code"
                :data-test="`program-${choice.code}`"
                @click="pickProgram(choice.code)"
              >
                <span class="glyph" aria-hidden="true">&lt;/&gt;</span>
                <b>{{ programName(choice) }}</b>
                <small>{{ choice.code }}</small>
              </button>
            </template>
            <template v-else>
              <button
                v-for="year in cohorts"
                :key="year"
                type="button"
                class="opt"
                :aria-pressed="cohort === year"
                :data-test="`cohort-${year}`"
                @click="pickCohort(year)"
              >
                <b>{{ m.cohortOption(year) }}</b>
                <small>{{ m.cohortSub(program ?? '', year) }}</small>
              </button>
            </template>
            <button type="button" class="opt" :aria-pressed="notListed" data-test="not-listed-choice" @click="pickNotListed">
              <b>{{ step === 'program' ? m.programNotListed : m.cohortNotListed }}</b>
            </button>
          </div>
          <StatusRegion>
            <div v-if="notListed" class="callout info" data-test="not-listed">
              <Icon name="info" />
              <div class="way-out">
                <p>{{ step === 'program' ? m.notListedNote : m.cohortNotListedNote }}</p>
                <RouterLink class="btn sm" :to="{ name: 'guides' }">{{ m.guides }}</RouterLink>
                <RouterLink class="btn sm" :to="{ name: 'settings' }">{{ m.settings }}</RouterLink>
                <button class="btn sm ghost" type="button" data-test="sign-out" @click="signOut"><Icon name="logout" size="sm" />{{ m.signOut }}</button>
              </div>
            </div>
          </StatusRegion>
          <template v-if="step === 'program'">
            <details v-if="notOffered.length" class="not-offered" data-test="not-offered">
              <summary>{{ m.otherPrograms(notOffered.length) }}</summary>
              <ul>
                <li v-for="choice in notOffered" :key="choice.code">{{ programName(choice) }} <span class="t3">· {{ choice.code }}</span></li>
              </ul>
            </details>
            <p class="small t3" data-test="program-note">{{ offered.length ? m.programNote(offered.map((choice) => choice.code).join(', ')) : m.noProgramOffered }}</p>
          </template>
          <p v-else class="small t3">{{ m.cohortNote }}</p>
        </template>

        <template v-else>
          <div class="card">
            <GoalFields
              v-model:graduation="goal.graduation"
              v-model:credits="goal.credits"
              v-model:internship="goal.internship"
              id-prefix="onboarding"
              :fields="[...goalFields]"
              :errors="goalErrors"
              errors-lang="en"
            />
          </div>
          <p v-if="step === 'graduation'" class="small t3">{{ m.graduationNote }}</p>
        </template>

        <p v-if="missing" id="missing" class="callout bad" role="alert"><Icon name="alert" /><span>{{ missing === 'program' ? m.pickProgram : m.pickCohort }}</span></p>
        <div v-if="otherErrors.length" class="callout bad" role="alert" data-test="rejected">
          <Icon name="alert" />
          <div><p>{{ m.rejected }}</p><p v-for="error in otherErrors" :key="error" class="small" lang="en">{{ error }}</p></div>
        </div>
        <p v-if="saveFailed" class="callout bad" role="alert" data-test="save-failed"><Icon name="alert" /><span>{{ m.saveFailed }}</span></p>

        <div class="wizard-nav">
          <button v-if="position > 0" class="btn" type="button" @click="show(STEPS[position - 1]!)"><Icon name="left" size="sm" />{{ m.back }}</button>
          <span v-else />
          <button v-if="!notListed" class="btn primary" type="submit" :disabled="saving">
            {{ saving ? m.saving : position === STEPS.length - 1 ? m.finish : m.next }}<Icon name="right" size="sm" />
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.wizard { max-width: 860px; margin: 0 auto; display: grid; gap: 26px; padding: 24px 16px 96px; align-content: start; min-height: 100vh; }
.wizard-body { display: grid; gap: 26px; }
.wizard-body:focus { outline: none; }
.wizard-top { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
.wizard-tools { display: flex; gap: 6px; align-items: center; }
.dots { display: flex; gap: 8px; align-items: center; list-style: none; margin: 0; padding: 0; }
.dots li { height: 6px; width: 6px; border-radius: 999px; background: var(--surface-3); transition: width 0.25s, background 0.25s; }
.dots li.on { width: 24px; background: var(--info); }
.dots li.done { background: var(--acc); }
.eyebrow { font-size: 13px; font-weight: 650; color: var(--ink-3); margin-bottom: 8px; }
.q { font: 700 clamp(28px, 4vw, 42px) / 1.08 var(--display); letter-spacing: -0.03em; }
.q:focus { outline: none; }
.options { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }
.opt {
  position: relative; text-align: left; padding: 18px; border-radius: 14px; background: var(--surface); color: var(--ink);
  border: 1px solid var(--edge); box-shadow: var(--shadow-sm); cursor: pointer; display: grid; gap: 8px; font: inherit;
}
.opt:hover:not([disabled]) { border-color: var(--edge-strong); }
.opt[aria-pressed='true'] { background: var(--hi); border-color: var(--info); box-shadow: 0 0 0 1px var(--info); }
.opt[aria-pressed='true']::after {
  content: '✓'; position: absolute; top: 12px; right: 14px; width: 22px; height: 22px; border-radius: 50%;
  background: var(--info); color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 13px;
}
.opt small { color: var(--ink-2); font-size: 13px; }
.not-offered { font-size: 14px; color: var(--ink-2); }
.not-offered summary { cursor: pointer; font-weight: 600; }
.not-offered ul { margin: 8px 0 0; padding-left: 1.2em; display: grid; gap: 4px; }
.way-out { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.way-out p { flex-basis: 100%; }
.wizard-nav { display: flex; justify-content: space-between; gap: 12px; }
.wizard-nav .btn.primary { min-width: 140px; justify-content: center; }
@media (max-width: 420px) {
  .wizard-top :deep(.brand .name) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
}
</style>
