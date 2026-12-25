<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { copyText } from '../clipboard.js';
import SelectMenu from '../components/SelectMenu.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { fetchCurriculum } from '../curriculum/api.js';
import { courseName, localGroupName } from '../curriculum/present.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { currentTermNow, sameTerm, termName } from '../terms.js';
import { fetchPlan, fetchPlans } from './api.js';
import { nextTerm } from './board.js';
import { readLastPlan } from './last-plan.js';
import { courseMap } from './present.js';
import { TERM_CODES_MESSAGES } from './term-codes-messages.js';

const CODE_SEPARATOR = ', ';

const auth = useAuth();
const route = useRoute();
const locale = useLocale();
const m = useMessages(TERM_CODES_MESSAGES);
const term = nextTerm(currentTermNow());

const list = useAsyncLoad(
  'the plans for the course codes',
  async () => (auth.signedIn ? (await fetchPlans()).plans : null),
  () => auth.user?.id ?? null,
);
const picked = ref<string | null>(null);
const chosen = computed(() => {
  const plans = list.data.value ?? [];
  const preferred = picked.value ?? readLastPlan();
  return plans.find((plan) => plan.id === preferred) ?? plans[0] ?? null;
});
const detail = useAsyncLoad(
  'the plan for the course codes',
  async () => {
    if (!chosen.value) return null;
    const plan = await fetchPlan(chosen.value.id);
    const curriculum = await fetchCurriculum(plan.curriculum.programCode, plan.curriculum.cohortYear);
    return { plan, groups: curriculum.requirementGroups };
  },
  () => chosen.value?.id ?? null,
);

const failed = computed(() => list.status.value === 'failed' || detail.status.value === 'failed');
const loading = computed(() => list.status.value === 'loading' || (chosen.value !== null && detail.data.value === null));

const rows = computed(() => {
  if (!detail.data.value) return [];
  const { plan, groups } = detail.data.value;
  const courses = courseMap(groups);
  const placements = plan.terms.find((planned) => sameTerm(planned.term, term))?.placements ?? [];
  return placements.map((placement) => {
    if (placement.kind === 'course') {
      const code = placement.courseCode!;
      const course = courses.get(code)?.course;
      return { code, name: course ? courseName(course, locale.lang) : null, credits: course?.credits ?? null };
    }
    const group = groups.find((candidate) => candidate.id === placement.requirementGroupId);
    return { code: null, name: group ? localGroupName(group, locale.lang) : null, credits: placement.credits ?? null };
  });
});
const allCodes = computed(() => rows.value.flatMap((row) => (row.code ? [row.code] : [])).join(CODE_SEPARATOR));
const planLink = computed(() => ({ name: 'plan', params: { id: chosen.value?.id } }));

const copied = ref<string | null>(null);
const manual = ref<string | null>(null);
const manualField = ref<HTMLInputElement | null>(null);

function clearCopy(): void {
  copied.value = null;
  manual.value = null;
}

function pick(id: string): void {
  clearCopy();
  picked.value = id;
}

async function copy(text: string, event: Event): Promise<void> {
  const button = event.currentTarget as HTMLButtonElement;
  clearCopy();
  const done = await copyText(text, async () => {
    manual.value = text;
    await nextTick();
    manualField.value?.focus();
    manualField.value?.select();
  });
  if (!done) return;
  if (manual.value !== null) button.focus();
  manual.value = null;
  copied.value = text;
}

const panel = ref<HTMLElement | null>(null);
const retry = runThenFocus(() => (list.status.value === 'failed' ? list.reload() : detail.reload()), panel);
</script>

<template>
  <section ref="panel" class="card term-codes" tabindex="-1" data-test="term-codes">
    <RouterLink v-if="!auth.signedIn" class="link" :to="{ name: 'sign-in', query: { redirect: route.fullPath } }">{{ m.signIn }}</RouterLink>
    <template v-else>
      <div class="codes-head">
        <h2>{{ m.heading(termName(term, locale.lang)) }}</h2>
        <SelectMenu
          v-if="chosen && list.data.value!.length > 1"
          :model-value="chosen.id"
          :options="list.data.value!.map((plan) => ({ value: plan.id, label: plan.name }))"
          :aria-label="`${m.plan}: ${chosen.name}`"
          @update:model-value="pick"
        />
      </div>

      <div v-if="failed" class="callout bad" role="alert">
        <Icon name="alert" />
        <div>
          <p>{{ m.loadFailed }}</p>
          <button class="btn sm" type="button" @click="retry">{{ m.retry }}</button>
        </div>
      </div>
      <p v-else-if="loading" class="t3" role="status">{{ m.loading }}</p>
      <RouterLink v-else-if="!chosen" class="btn" :to="{ name: 'plans' }" data-test="make-plan">{{ m.makePlan }}</RouterLink>
      <p v-else-if="rows.length === 0" data-test="empty-term">
        {{ m.emptyTerm }} <RouterLink class="link" :to="planLink">{{ m.openPlan }}</RouterLink>
      </p>
      <template v-else>
        <ul class="rows">
          <li v-for="(row, i) in rows" :key="i" data-test="term-course">
            <div class="what">
              <code v-if="row.code">{{ row.code }}</code>
              <RouterLink v-else class="link" :to="planLink" data-test="choose-slot">{{ m.notChosen }}</RouterLink>
              <span v-if="row.name">{{ row.name }}</span>
            </div>
            <span v-if="row.credits !== null" class="credits">{{ m.credits(row.credits) }}</span>
            <button
              v-if="row.code"
              class="btn sm icon-only"
              type="button"
              :aria-label="m.copy(row.code)"
              :title="m.copy(row.code)"
              data-test="copy-code"
              @click="copy(row.code, $event)"
            >
              <Icon :name="copied === row.code ? 'check' : 'copy'" size="sm" />
            </button>
          </li>
        </ul>
        <button v-if="allCodes" class="btn copy-all" type="button" data-test="copy-all" @click="copy(allCodes, $event)">
          <Icon :name="copied === allCodes ? 'check' : 'copy'" size="sm" />{{ m.copyAll }}
        </button>
        <input
          v-if="manual !== null"
          ref="manualField"
          class="input mono"
          type="text"
          readonly
          :value="manual"
          :aria-label="m.pressCopyKeys"
          data-test="manual-copy"
        />
        <StatusRegion>
          <span v-if="copied" class="sr-only" data-test="copied">{{ m.copied(copied) }}</span>
          <p v-else-if="manual !== null" class="hint">{{ m.pressCopyKeys }}</p>
        </StatusRegion>
      </template>
    </template>
  </section>
</template>

<style scoped>
.term-codes {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  justify-items: start;
}
.codes-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}
.codes-head > * {
  max-width: 100%;
}
.codes-head h2 {
  margin: 0;
}
p {
  margin: 0;
}
.rows,
.term-codes > .input {
  width: 100%;
}
.card ul.rows {
  list-style: none;
  margin: 0;
  padding: 0;
}
.rows li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 32px;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
}
.rows li + li {
  border-top: 1px solid var(--line);
}
.what {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 10px;
}
.what code {
  font: 700 14px var(--mono);
}
.credits {
  font-size: 13px;
  color: var(--ink-3);
}
.rows button {
  grid-column: 3;
}
</style>
