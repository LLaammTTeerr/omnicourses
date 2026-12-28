<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { reportFailure, useAsyncLoad } from '../async-load.js';
import { vBusy } from '../components/busy.js';
import { focusDialogOpener } from '../focus.js';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import { termName } from '../terms.js';
import { useOnboarding } from '../onboarding/store.js';
import { usePageTitle } from '../page-title.js';
import EmptyState from '../components/EmptyState.vue';
import LoadSwap from '../components/LoadSwap.vue';
import Skeleton from '../components/Skeleton.vue';
import StatusRegion from '../components/StatusRegion.vue';
import { useOptimistic } from '../motion.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import SharePlanDialog from '../sharing/SharePlanDialog.vue';
import { deletePlanIfThere, fitPlanName, generatorNaming, usePlanActions } from './actions.js';
import { createPlan, duplicatePlan, fetchPlans, renamePlan, type PlanListItem, type PlanSummary } from './api.js';
import DeletePlanDialog from './DeletePlanDialog.vue';
import { PLANNER_MESSAGES } from './messages.js';
import PlanNameDialog from './PlanNameDialog.vue';

const onboarding = useOnboarding();
const locale = useLocale();
const toast = useToast();
const router = useRouter();
const route = useRoute();
const m = useMessages(PLANNER_MESSAGES);

const plans = ref<PlanListItem[]>([]);
const { value: shownPlans, run: showWhile } = useOptimistic(() => plans.value);
const { status, reload } = useAsyncLoad('the plans', async () => {
  plans.value = (await fetchPlans()).plans;
});

const answers = useAsyncLoad('the onboarding answers', () => onboarding.load({ confirmed: true }));
const program = computed(() => {
  const saved = answers.status.value === 'loaded' ? onboarding.answers : null;
  return saved?.program && saved.cohort ? { code: saved.program, cohort: saved.cohort } : null;
});

const startsHere = computed(() => status.value === 'loaded' && plans.value.length === 0 && program.value !== null);

const root = useTemplateRef<HTMLElement>('root');
const heading = useTemplateRef<HTMLHeadingElement>('heading');
const newPlanButton = useTemplateRef<HTMLButtonElement>('newPlanButton');

const naming = shallowRef<{ plan: PlanSummary | null } | null>(null);
const deleting = shallowRef<PlanSummary | null>(null);
const sharing = shallowRef<PlanSummary | null>(null);
const { busy, dialogError, clearDialogError, attempt, attemptOrToast } = usePlanActions(() => naming.value !== null || deleting.value !== null);

function openNaming(plan: PlanSummary | null, event: MouseEvent): void {
  focusDialogOpener(event);
  clearDialogError();
  naming.value = { plan };
}

const withRenamed = (renamed: PlanSummary) => plans.value.map((plan) => (plan.id === renamed.id ? { ...plan, ...renamed } : plan));

async function rename(target: PlanSummary, name: string): Promise<void> {
  naming.value = null;
  const failure = await showWhile(withRenamed({ ...target, name }), async () => {
    plans.value = withRenamed(await renamePlan(target.id, name));
  });
  if (failure && reportFailure('Renaming the plan', failure.error)) toast.show(m.value.renameFailed(target.name), { label: m.value.retry, run: () => void rename(target, name) });
}

async function create(name: string): Promise<void> {
  if (!program.value) return;
  const { code, cohort } = program.value;
  await attempt('Creating a plan', async () => {
    const created = await createPlan({ name, programCode: code, cohortYear: cohort });
    toast.show(m.value.created(created.name));
    naming.value = null;
    await router.push({ name: 'plan', params: { id: created.id } });
  });
}

function saveName(name: string): Promise<void> {
  const target = naming.value?.plan ?? null;
  return target ? rename(target, name) : create(name);
}

async function copy(plan: PlanListItem): Promise<void> {
  await attemptOrToast('Copying the plan', async () => {
    const copied = await duplicatePlan(plan.id, fitPlanName(m.value.copyName(plan.name)));
    plans.value = [...plans.value, { ...copied, preview: plan.preview }];
    toast.show(m.value.copied(copied.name));
  });
}

function askDelete(plan: PlanSummary, event: MouseEvent): void {
  focusDialogOpener(event);
  clearDialogError();
  deleting.value = plan;
}

function openSharing(plan: PlanSummary, event: MouseEvent): void {
  focusDialogOpener(event);
  sharing.value = plan;
}

async function confirmDelete(): Promise<void> {
  const plan = deleting.value;
  if (!plan) return;
  const position = plans.value.findIndex((p) => p.id === plan.id);
  const done = await attempt('Deleting the plan', async () => {
    await deletePlanIfThere(plan.id);
    plans.value = plans.value.filter((p) => p.id !== plan.id);
    toast.show(m.value.deleted(plan.name));
  });
  if (!done) return;
  deleting.value = null;
  await nextTick();
  focusAfterDelete(position);
}

function focusAfterDelete(position: number): void {
  const names = [...(root.value?.querySelectorAll<HTMLElement>('.plan-name') ?? [])];
  const neighbour = names[Math.min(position, names.length - 1)];
  const create = newPlanButton.value?.disabled ? null : newPlanButton.value;
  (neighbour ?? create ?? heading.value)?.focus();
}

function previewOf(plan: PlanListItem): { span: string | null; counts: string[] } {
  const { firstTerm, lastTerm, termCount, courseCount, slotCount } = plan.preview;
  if (!firstTerm || !lastTerm) return { span: null, counts: [m.value.previewEmpty] };
  const counts = [...(termCount > 1 ? [m.value.termCount(termCount)] : []), m.value.courseCount(courseCount), ...(slotCount ? [m.value.slotCount(slotCount)] : [])];
  return { span: m.value.previewSpan(termName(firstTerm, locale.lang), termName(lastTerm, locale.lang)), counts };
}

const followsProgram = ({ curriculum }: PlanListItem) => curriculum.programCode === program.value?.code && curriculum.cohortYear === program.value.cohort;

function openCard(event: MouseEvent, plan: PlanSummary): void {
  if ((event.target as Element).closest('button, a')) return;
  void router.push({ name: 'plan', params: { id: plan.id } });
}

usePageTitle(() => m.value.title);
</script>

<template>
  <div ref="root" class="page plans-page">
    <header class="page-head">
      <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
      <div class="head-actions">
        <button v-if="!startsHere" ref="newPlanButton" class="btn primary" type="button" :disabled="!program || status !== 'loaded'" v-busy="busy" data-main-action data-test="new-plan" @click="openNaming(null, $event)">
          <Icon name="plus" size="sm" />{{ m.newPlan }}
        </button>
      </div>
    </header>

    <div v-if="answers.status.value === 'failed'" class="callout warn" role="alert" data-test="program-failed">
      <Icon name="alert" />
      <div>
        <p>{{ m.programFailed }}</p>
        <button class="btn sm" type="button" @click="answers.reload">{{ m.retry }}</button>
      </div>
    </div>
    <div v-else-if="answers.status.value === 'loaded' && !program" class="callout info" data-test="no-program">
      <Icon name="info" />
      <div>
        <p>{{ m.noProgram }}</p>
        <RouterLink class="btn sm" :to="{ name: 'settings' }">{{ m.openSettings }}</RouterLink>
      </div>
    </div>

    <LoadSwap v-if="status !== 'loaded'" :status="status" :failed-text="m.loadFailed" @retry="reload">
      <template #skeleton><div class="plan-list"><Skeleton v-for="n in 3" :key="n" shape="block" height="172px" /></div></template>
    </LoadSwap>
    <template v-else>
      <StatusRegion>
        <div v-if="plans.length === 0" class="card" data-test="empty">
          <EmptyState icon="columns" :title="m.empty" as="h2">
            <button v-if="startsHere" ref="newPlanButton" class="btn primary" type="button" v-busy="busy" data-main-action data-test="new-plan" @click="openNaming(null, $event)">{{ m.create }}</button>
            <RouterLink v-if="startsHere" class="btn" :to="{ name: 'plan-generate' }" data-test="generate-plan"><Icon name="flag" size="sm" />{{ m.generate }}</RouterLink>
          </EmptyState>
        </div>
      </StatusRegion>
      <TransitionGroup v-if="plans.length > 0" tag="ul" name="list" class="plan-list">
        <li v-for="plan in shownPlans" :key="plan.id" class="card plan-card" data-test="plan" @click="openCard($event, plan)">
          <div class="plan-card-head">
            <RouterLink class="plan-name" :to="{ name: 'plan', params: { id: plan.id } }" :title="plan.name">{{ plan.name }}</RouterLink>
            <Icon name="right" size="sm" />
          </div>
          <span v-if="program && !followsProgram(plan)" class="chip" data-test="other-curriculum">{{ m.curriculum(plan.curriculum.code) }}</span>
          <p v-if="previewOf(plan).span" class="plan-span" data-test="plan-span">{{ previewOf(plan).span }}</p>
          <ul class="plan-counts" data-test="plan-counts"><li v-for="count in previewOf(plan).counts" :key="count">{{ count }}</li></ul>
          <div class="plan-card-foot">
            <small>{{ m.updated(formatDateTime(plan.updatedAt, locale.lang)) }}</small>
            <div class="plan-card-acts" role="group" :aria-label="m.actionsFor(plan.name)">
              <button v-if="route.query.share === '1'" class="btn sm" type="button" data-test="share-plan-from-list" @click="openSharing(plan, $event)"><Icon name="globe" size="sm" />{{ m.share }}</button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.rename" :title="m.rename" data-test="rename" v-busy="busy" @click="openNaming(plan, $event)"><Icon name="edit" size="sm" /></button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.copy" :title="m.copy" data-test="copy" v-busy="busy" @click="copy(plan)"><Icon name="copy" size="sm" /></button>
              <button class="btn sm ghost icon-only" type="button" :aria-label="m.delete" :title="m.delete" data-test="delete" v-busy="busy" @click="askDelete(plan, $event)"><Icon name="trash" size="sm" /></button>
            </div>
          </div>
        </li>
      </TransitionGroup>
    </template>

    <PlanNameDialog
      :open="naming !== null"
      :title="naming?.plan ? m.renameTitle : m.createTitle"
      :body="naming?.plan || !program ? undefined : m.createBody(`${program.code} ${program.cohort}`)"
      :submit="naming?.plan ? m.save : m.create"
      :initial="naming?.plan?.name ?? ''"
      :busy="busy"
      :error="dialogError"
      @close="naming = null"
      :can-generate="naming !== null && !naming.plan"
      @save="saveName"
      @generate="router.push(generatorNaming($event))"
    />
    <SharePlanDialog v-if="route.query.share === '1'" :open="sharing !== null" :plan-id="sharing?.id ?? ''" :plan-name="sharing?.name ?? ''" @close="sharing = null" />
    <DeletePlanDialog :open="deleting !== null" :name="deleting?.name ?? ''" :busy="busy" :error="dialogError" @close="deleting = null" @confirm="confirmDelete" />
  </div>
</template>

<style scoped>
.plan-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; }
.plan-card { display: flex; flex-direction: column; gap: 8px; min-width: 0; padding: 16px; cursor: pointer; transition: border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out); }
.plan-card:has(.plan-name:focus-visible) { outline: 2px solid var(--info); outline-offset: 2px; }
.plan-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.plan-card-head .icon { flex: none; margin-top: 4px; color: var(--ink-3); transition: transform var(--dur-small) var(--ease-spring); }
.plan-name { min-width: 0; font-size: var(--fs-lg); font-weight: 600; line-height: 1.4; color: var(--ink); text-decoration: none; overflow-wrap: anywhere; outline: none; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
.plan-card > .chip { align-self: flex-start; }
.plan-span { margin: 0; font-size: var(--fs-md); font-weight: 500; }
.plan-counts { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0 16px; font-size: var(--fs-md); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.plan-card-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; padding-top: 8px; }
.plan-card-foot small { font-size: var(--fs-sm); color: var(--ink-3); }
.plan-card-acts { display: flex; gap: 4px; }
@media (hover: hover) {
  .plan-card:hover { border-color: var(--edge-strong); box-shadow: var(--shadow); }
  .plan-card:hover .plan-card-head .icon { transform: translateX(4px); }
}
</style>
