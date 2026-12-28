<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useTemplateRef } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { useAsyncLoad } from '../async-load.js';
import { focusDialogOpener } from '../focus.js';
import { formatDateTime, useLocale, useMessages } from '../locale.js';
import { termName } from '../terms.js';
import { useOnboarding } from '../onboarding/store.js';
import { usePageTitle } from '../page-title.js';
import StatusRegion from '../components/StatusRegion.vue';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import SharePlanDialog from '../sharing/SharePlanDialog.vue';
import { deletePlanIfThere, fitPlanName, usePlanActions } from './actions.js';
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
const { status, reload } = useAsyncLoad('the plans', async () => {
  plans.value = (await fetchPlans()).plans;
});

const answers = useAsyncLoad('the onboarding answers', () => onboarding.load());
const program = computed(() => {
  const answers = onboarding.answers;
  return answers?.program && answers.cohort ? { code: answers.program, cohort: answers.cohort } : null;
});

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

async function rename(target: PlanSummary, name: string): Promise<void> {
  const done = await attempt('Renaming the plan', async () => {
    const renamed = await renamePlan(target.id, name);
    plans.value = plans.value.map((plan) => (plan.id === renamed.id ? { ...plan, ...renamed } : plan));
    toast.show(m.value.renamed(renamed.name));
  });
  if (done) naming.value = null;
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

function previewOf(plan: PlanListItem): { span: string | null; counts: string } {
  const p = plan.preview;
  if (!p.firstTerm || !p.lastTerm) return { span: null, counts: m.value.previewEmpty };
  const lang = locale.lang;
  return { span: m.value.previewSpan(termName(p.firstTerm, lang), termName(p.lastTerm, lang)), counts: m.value.previewCounts(p.termCount, p.courseCount, p.slotCount) };
}

function openCard(event: MouseEvent, plan: PlanSummary): void {
  if ((event.target as Element).closest('button, a')) return;
  void router.push({ name: 'plan', params: { id: plan.id } });
}

usePageTitle(() => m.value.title);
</script>

<template>
  <div ref="root" class="page plans-page">
    <header class="page-head">
      <div>
        <h1 ref="heading" tabindex="-1">{{ m.title }}</h1>
        <p>{{ m.listLead }}</p>
      </div>
      <div class="head-actions">
        <button ref="newPlanButton" class="btn primary" type="button" :disabled="!program || status !== 'loaded' || busy" data-test="new-plan" @click="openNaming(null, $event)">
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
    <p v-else-if="answers.status.value === 'loaded' && !program" class="callout warn" data-test="no-program">
      <Icon name="info" /><span>{{ m.noProgram }} <RouterLink class="link" :to="{ name: 'settings' }">{{ m.openSettings }}</RouterLink></span>
    </p>

    <p v-if="status === 'loading'" class="t3">{{ m.loading }}</p>
    <div v-else-if="status === 'failed'" class="callout bad" role="alert">
      <Icon name="alert" />
      <div>
        <p>{{ m.loadFailed }}</p>
        <button class="btn sm" type="button" @click="reload">{{ m.retry }}</button>
      </div>
    </div>
    <template v-else>
      <StatusRegion>
        <div v-if="plans.length === 0" class="card empty" data-test="empty">
          <b>{{ m.empty }}</b>
          <p class="small t2">{{ m.emptyHint }}</p>
        </div>
      </StatusRegion>
      <ul v-if="plans.length > 0" class="plan-list">
        <li v-for="plan in plans" :key="plan.id" class="card plan-card" data-test="plan" @click="openCard($event, plan)">
          <div class="plan-card-main">
            <RouterLink class="plan-name" :to="{ name: 'plan', params: { id: plan.id } }" :title="plan.name">{{ plan.name }}</RouterLink>
            <p v-if="previewOf(plan).span" class="plan-span" data-test="plan-span"><Icon name="cap" size="sm" />{{ previewOf(plan).span }}</p>
            <p class="plan-counts" data-test="plan-counts">{{ previewOf(plan).counts }}</p>
            <p class="small t3">{{ m.curriculum(plan.curriculum.code) }} · {{ m.updated(formatDateTime(plan.updatedAt, locale.lang)) }}</p>
          </div>
          <div class="plan-card-acts" role="group" :aria-label="m.actionsFor(plan.name)">
            <button v-if="route.query.share === '1'" class="btn sm" type="button" data-test="share-plan-from-list" @click="openSharing(plan, $event)">
              <Icon name="globe" size="sm" />{{ m.share }}
            </button>
            <button class="btn sm" type="button" data-test="rename" :disabled="busy" @click="openNaming(plan, $event)"><Icon name="edit" size="sm" />{{ m.rename }}</button>
            <button class="btn sm" type="button" data-test="copy" :disabled="busy" @click="copy(plan)"><Icon name="copy" size="sm" />{{ m.copy }}</button>
            <button class="btn sm ghost" type="button" data-test="delete" :disabled="busy" @click="askDelete(plan, $event)"><Icon name="trash" size="sm" />{{ m.delete }}</button>
          </div>
        </li>
      </ul>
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
      @save="saveName"
    />

    <SharePlanDialog v-if="route.query.share === '1'" :open="sharing !== null" :plan-id="sharing?.id ?? ''" :plan-name="sharing?.name ?? ''" @close="sharing = null" />
    <DeletePlanDialog :open="deleting !== null" :name="deleting?.name ?? ''" :busy="busy" :error="dialogError" @close="deleting = null" @confirm="confirmDelete" />
  </div>
</template>

<style scoped>
.plans-page .empty { text-align: center; display: grid; gap: 4px; }
.plan-list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 14px; }
.plan-card {
  display: grid; grid-template-rows: 1fr auto; gap: 14px; cursor: pointer; min-width: 0;
  transition: border-color var(--dur-small) var(--ease-out), box-shadow var(--dur-small) var(--ease-out), transform var(--dur-small) var(--ease-move);
}
.plan-card:hover { border-color: var(--edge-strong); box-shadow: var(--shadow-lg); transform: translateY(-1px); }
.plan-card:has(.plan-name:focus-visible) { outline: 2px solid var(--info); outline-offset: 2px; }
.plan-card-main { min-width: 0; display: grid; gap: 6px; align-content: start; }
.plan-name {
  font: 700 var(--fs-lg) var(--display); color: var(--ink); text-decoration: none; overflow-wrap: anywhere; outline: none;
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden;
}
.plan-span { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: var(--fs-md); color: var(--ink-2); }
.plan-span .icon { color: var(--ink-3); }
.plan-counts { font-size: var(--fs-md); color: var(--ink-2); font-variant-numeric: tabular-nums; }
.plan-card-acts { display: flex; gap: 8px; flex-wrap: wrap; padding-top: 12px; border-top: 1px solid var(--edge); }
</style>
