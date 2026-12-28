<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { vBusy } from '../components/busy.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import SelectMenu from '../components/SelectMenu.vue';
import Skeleton from '../components/Skeleton.vue';
import { runThenFocus } from '../focus.js';
import { useMessages } from '../locale.js';
import { shake } from '../motion.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { creditsProblem, useAnswerForm } from './answers.js';
import GoalFields from './GoalFields.vue';
import { STUDY_MESSAGES } from './messages.js';
import { useOnboarding } from './store.js';

const FIELD_COUNT = 4;

const onboarding = useOnboarding();
const toast = useToast();
const m = useMessages(STUDY_MESSAGES);

const { status, reload, program, cohort, goal, choices: allChoices, cohorts, programName, saving, saveFailed, goalErrors, otherErrors, save: saveAnswers } = useAnswerForm(undefined, { fresh: true });
const heading = ref<HTMLHeadingElement | null>(null);
const form = ref<HTMLFormElement | null>(null);

const retry = runThenFocus(reload, heading);
const saved = computed(() => onboarding.answers);

const auditWillChange = computed(() => program.value !== saved.value?.program || cohort.value !== saved.value?.cohort);

const programOptions = computed(() => {
  const options = allChoices.value.filter((choice) => choice.offered).map((choice) => ({ value: choice.code, label: programName(choice), short: choice.code }));
  const kept = allChoices.value.find((choice) => choice.code === saved.value?.program && !choice.offered);
  return kept ? [...options, { value: kept.code, label: m.value.notOffered(programName(kept)), disabled: true }] : options;
});

const cohortOptions = computed(() => {
  const options = cohorts.value.map((year) => ({ value: year, label: String(year) }));
  const keptYear = program.value === saved.value?.program ? saved.value.cohort : null;
  if (keptYear === null || cohorts.value.includes(keptYear)) return options;
  const kept = { value: keptYear, label: m.value.notOffered(String(keptYear)), disabled: true };
  return [...options, kept].sort((a, b) => a.value - b.value);
});

function pickProgram(code: string): void {
  program.value = code;
  if (code === saved.value?.program) cohort.value = saved.value.cohort;
  else if (cohort.value === null || !cohorts.value.includes(cohort.value)) cohort.value = cohorts.value[0] ?? null;
}

async function save(): Promise<void> {
  if (saving.value) return;
  if (creditsProblem(goal.credits)) {
    shake(form.value);
    document.getElementById('study-credits')?.focus();
    return;
  }
  if (await saveAnswers(onboarding.finished)) toast.show(m.value.saved);
  else shake(form.value);
}
</script>

<template>
  <section id="study" class="card flush" aria-labelledby="study-title">
    <div class="card-head"><h2 id="study-title" ref="heading" tabindex="-1">{{ m.title }}</h2></div>
    <LoadSwap :status="status" :failed-text="m.loadFailed" @retry="retry">
      <template #skeleton>
        <div class="study-form">
          <Skeleton v-for="field in FIELD_COUNT" :key="field" shape="block" height="66px" />
        </div>
      </template>

      <EmptyState v-if="!onboarding.finished" icon="cap" :title="m.unfinished">
        <RouterLink class="btn primary" :to="{ name: 'onboarding' }" data-test="finish-onboarding">{{ m.continue }}</RouterLink>
      </EmptyState>
      <form v-else ref="form" class="study-form" novalidate :aria-busy="saving" data-test="study-form" @submit.prevent="save">
        <div class="study-program">
          <div class="field">
            <span class="label">{{ m.program }}</span>
            <SelectMenu :model-value="program" :aria-label="m.program" :options="programOptions" @update:model-value="pickProgram" />
          </div>
          <div class="field">
            <span class="label">{{ m.cohort }}</span>
            <SelectMenu v-model="cohort" :aria-label="m.cohort" :options="cohortOptions" />
          </div>
        </div>
        <GoalFields class="study-goals" v-model:graduation="goal.graduation" v-model:credits="goal.credits" v-model:internship="goal.internship" id-prefix="study" :errors="goalErrors" errors-lang="en" />
        <div class="form-foot">
          <div class="form-msg">
            <div v-if="otherErrors.length" class="callout bad small" role="alert"><Icon name="alert" size="sm" /><div><p v-for="error in otherErrors" :key="error" lang="en">{{ error }}</p></div></div>
            <p v-else-if="saveFailed" class="callout bad small" role="alert" data-test="study-save-failed"><Icon name="alert" size="sm" /><span>{{ m.saveFailed }}</span></p>
            <p v-else-if="auditWillChange" class="callout info small" role="status" data-test="audit-changes"><Icon name="info" size="sm" /><span>{{ m.auditChanges }}</span></p>
          </div>
          <button class="btn primary" type="submit" v-busy="saving">{{ m.save }}</button>
        </div>
      </form>
    </LoadSwap>
  </section>
</template>

<style scoped>
.study-form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; padding: 8px 22px 16px; }
.study-program { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px 22px; align-items: start; }
.study-form > .study-goals { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 22px; }
@media (max-width: 620px) {
  .study-form { padding: 8px 16px 16px; }
  .study-program, .study-form > .study-goals { grid-template-columns: minmax(0, 1fr); }
}
</style>
