<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { newestOnly, reportFailure } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import { useOnboarding } from '../onboarding/store.js';
import { runThenFocus } from '../focus.js';
import { usePageTitle } from '../page-title.js';
import Icon from '../shell/Icon.vue';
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
onBeforeUnmount(opens.drop);

usePageTitle(() => m.value.title);
const page = ref<HTMLElement | null>(null);
const retry = runThenFocus(open, page);
</script>

<template>
  <div ref="page" class="page" tabindex="-1">
    <div v-if="failed" class="callout bad" role="alert" data-test="entry-failed">
      <Icon name="alert" />
      <div>
        <p>{{ m.loadFailed }}</p>
        <button class="btn sm" type="button" @click="retry">{{ m.retry }}</button>
        <RouterLink class="btn sm ghost" :to="{ name: 'plan-list' }">{{ m.backToList }}</RouterLink>
      </div>
    </div>
    <p v-else class="t3" role="status">{{ m.opening }}</p>
  </div>
</template>
