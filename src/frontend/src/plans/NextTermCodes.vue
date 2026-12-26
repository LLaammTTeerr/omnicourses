<script setup lang="ts">
import { computed, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import SelectMenu from '../components/SelectMenu.vue';
import { fetchCurriculum } from '../curriculum/api.js';
import { runThenFocus } from '../focus.js';
import { useLocale, useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { currentTermNow, sameTerm, termName } from '../terms.js';
import { fetchPlan, fetchPlans } from './api.js';
import { nextTerm } from './board.js';
import { readLastPlan } from './last-plan.js';
import { TERM_CODES_MESSAGES } from './term-codes-messages.js';
import TermCodesList from './TermCodesList.vue';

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

const placements = computed(() => detail.data.value?.plan.terms.find((planned) => sameTerm(planned.term, term))?.placements ?? []);
const planLink = computed(() => ({ name: 'plan', params: { id: chosen.value?.id } }));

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
          @update:model-value="picked = $event"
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
      <p v-else-if="placements.length === 0" data-test="empty-term">
        {{ m.emptyTerm }} <RouterLink class="link" :to="planLink">{{ m.openPlan }}</RouterLink>
      </p>
      <TermCodesList v-else :key="chosen.id" :placements="placements" :groups="detail.data.value!.groups" :plan-link="planLink" />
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
</style>
