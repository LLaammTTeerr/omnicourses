<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onBeforeRouteLeave, RouterLink, useRouter } from 'vue-router';
import { newestOnly, reportFailure } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import { useOnboarding } from '../onboarding/store.js';
import { runThenFocus } from '../focus.js';
import LoadFailed from '../components/LoadFailed.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import { usePageTitle } from '../page-title.js';
import { fetchPlans } from './api.js';
import { defaultPlanMakerBeforeListing } from './default-plan.js';
import { readLastPlan } from './last-plan.js';
import { PLANNER_MESSAGES } from './messages.js';

const auth = useAuth();
const onboarding = useOnboarding();
const router = useRouter();
const m = useMessages(PLANNER_MESSAGES);
const failed = ref(false);
const opens = newestOnly();

async function open(): Promise<void> {
  const isNewest = opens.start();
  failed.value = false;
  try {
    const makeDefaultPlan = defaultPlanMakerBeforeListing();
    const { plans } = await fetchPlans();
    if (!isNewest()) return;
    const last = readLastPlan();
    const pick = plans.find((p) => p.id === last) ?? plans[0];
    if (pick) {
      await router.replace({ name: 'plan', params: { id: pick.id } });
      return;
    }
    const answers = await onboarding.load({ confirmed: true }).catch(() => null);
    if (!isNewest()) return;
    if (!answers?.program || !answers.cohort) {
      await router.replace({ name: 'plan-list' });
      return;
    }
    const made = await makeDefaultPlan(auth.user!.id, { name: m.value.defaultPlanName, programCode: answers.program, cohortYear: answers.cohort });
    if (!isNewest()) return;
    await router.replace({ name: 'plan', params: { id: made.id } });
  } catch (e) {
    if (isNewest() && reportFailure('Opening the planner', e)) failed.value = true;
  }
}
onMounted(open);
onBeforeRouteLeave(opens.drop);
onBeforeUnmount(opens.drop);

usePageTitle(() => m.value.title);
const page = ref<HTMLElement | null>(null);
const retry = runThenFocus(open, page);
</script>

<template>
  <div ref="page" class="page" tabindex="-1">
    <div v-if="failed" data-test="entry-failed" class="entry-failed">
      <LoadFailed :text="m.loadFailed" @retry="retry" />
      <RouterLink class="btn ghost" :to="{ name: 'plan-list' }">{{ m.allPlansLink }}</RouterLink>
    </div>
    <LoadSwap v-else status="loading" :failed-text="m.loadFailed">
      <template #skeleton>
        <div class="entry-skeleton">
          <Skeleton width="240px" height="32px" />
          <Skeleton shape="block" height="112px" />
          <div class="entry-terms"><Skeleton v-for="n in 3" :key="n" shape="block" height="360px" /></div>
        </div>
      </template>
    </LoadSwap>
  </div>
</template>

<style scoped>
.entry-failed { display: grid; gap: 12px; justify-items: start; }
.entry-skeleton { display: grid; gap: 16px; }
.entry-terms { display: grid; grid-template-columns: repeat(auto-fit, minmax(236px, 1fr)); gap: 12px; }
</style>
