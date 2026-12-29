<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { statusOf } from '../api.js';
import { reportFailure } from '../async-load.js';
import { vBusy } from '../components/busy.js';
import { usePopover } from '../components/popover.js';
import { focusDialogOpener } from '../focus.js';
import { useMessages } from '../locale.js';
import Icon from '../shell/Icon.vue';
import { useToast } from '../shell/toast.js';
import { deletePlanIfThere, fitPlanName, generatorNaming, usePlanActions } from './actions.js';
import { createPlan, duplicatePlan, fetchPlans, type PlanCurriculum, type PlanSummary } from './api.js';
import DeletePlanDialog from './DeletePlanDialog.vue';
import { PLANNER_MESSAGES } from './messages.js';
import PlanNameDialog from './PlanNameDialog.vue';

const MENU_HEIGHT_PX = 240;
const MENU_WIDTH_PX = 260;

const props = defineProps<{ id: string; name: string; curriculum: PlanCurriculum; busy?: boolean }>();
const emit = defineEmits<{ 'what-if': []; planMissing: [] }>();
const router = useRouter();
const toast = useToast();
const m = useMessages(PLANNER_MESSAGES);

const root = ref<HTMLElement | null>(null);
const trigger = ref<HTMLButtonElement | null>(null);
const { open, position, show, hide } = usePopover(root, { heightPx: MENU_HEIGHT_PX, minWidthPx: MENU_WIDTH_PX });

const plans = ref<PlanSummary[]>([]);
const naming = ref(false);
const deleting = ref(false);
const canDelete = computed(() => plans.value.length > 1);
const { busy: actionBusy, dialogError, clearDialogError, attempt, attemptOrToast } = usePlanActions(() => naming.value || deleting.value);
const busy = computed(() => Boolean(props.busy) || actionBusy.value);

async function load(): Promise<void> {
  try {
    plans.value = (await fetchPlans()).plans;
  } catch (e) {
    reportFailure('Loading the plans for the tabs', e);
  }
}
watch(() => props.id, load, { immediate: true });
watch(() => props.id, hide);

function closeWithEscape(): void {
  if (!open.value || naming.value || deleting.value) return;
  hide();
  trigger.value?.focus();
}
function closeWhenFocusLeaves(event: FocusEvent): void {
  if (event.relatedTarget && !root.value?.contains(event.relatedTarget as Node)) hide();
}

const openPlan = (id: string) => router.push({ name: 'plan', params: { id } });

async function copy(name: string): Promise<void> {
  if (busy.value) return;
  const { id } = props;
  await attemptOrToast('Copying the plan', async () => {
    const made = await duplicatePlan(id, fitPlanName(name)).catch((e: unknown) => {
      if (statusOf(e) === 404) emit('planMissing');
      throw e;
    });
    toast.show(m.value.copied(made.name));
    await openPlan(made.id);
  });
}
defineExpose({ copy });

function openNaming(event: MouseEvent): void {
  if (busy.value) return;
  focusDialogOpener(event);
  clearDialogError();
  naming.value = true;
}
async function create(name: string): Promise<void> {
  if (busy.value) return;
  const { programCode, cohortYear } = props.curriculum;
  await attempt('Creating a plan', async () => {
    const made = await createPlan({ name, programCode, cohortYear });
    naming.value = false;
    toast.show(m.value.created(made.name));
    await openPlan(made.id);
  });
}

function askDelete(event: MouseEvent): void {
  if (busy.value) return;
  focusDialogOpener(event);
  clearDialogError();
  deleting.value = true;
}
async function confirmDelete(): Promise<void> {
  if (busy.value) return;
  const { id, name } = props;
  const next = plans.value.find((p) => p.id !== id);
  const done = await attempt('Deleting the plan', () => deletePlanIfThere(id));
  if (!done) return;
  deleting.value = false;
  toast.show(m.value.deleted(name));
  await router.replace(next ? { name: 'plan', params: { id: next.id } } : { name: 'plan-list' });
}
</script>

<template>
  <div ref="root" class="plan-switch" @keydown.esc="closeWithEscape" @focusout="closeWhenFocusLeaves">
    <button ref="trigger" class="btn icon-only switch-trigger" type="button" :aria-expanded="open" aria-controls="plan-tabs" :aria-label="m.plansLabel" :title="m.plansLabel" data-test="plan-switch" @click="open ? hide() : show()">
      <Icon name="columns" size="sm" /><Icon name="down" size="sm" />
    </button>
    <nav id="plan-tabs" :class="['plan-tabs', { open }]" :style="position" :aria-label="m.plansLabel" data-test="plan-tabs">
      <template v-for="p in plans" :key="p.id">
        <RouterLink v-slot="{ href, navigate }" :to="{ name: 'plan', params: { id: p.id } }" custom>
          <a
            :href="href"
            :aria-current="p.id === id ? 'page' : undefined"
            :aria-disabled="busy && p.id !== id ? 'true' : undefined"
            :class="['press', { on: p.id === id, disabled: busy && p.id !== id }]"
            :title="p.name"
            data-test="plan-tab"
            @click="busy ? $event.preventDefault() : navigate($event)"
          >
            <span class="tab-name">{{ p.name }}</span>
          </a>
        </RouterLink>
        <button
          v-if="p.id === id && canDelete"
          class="del"
          type="button"
          v-busy="busy"
          :aria-label="m.deletePlan(p.name)"
          :title="m.deletePlan(p.name)"
          data-test="delete-plan"
          @click="askDelete"
        >
          <Icon name="trash" size="sm" />
        </button>
      </template>
      <button class="add" type="button" v-busy="busy" data-test="new-plan" @click="openNaming"><Icon name="plus" size="sm" />{{ m.newPlan }}</button>
      <button class="copy" type="button" v-busy="busy" data-test="what-if" @click="emit('what-if')"><Icon name="fork" size="sm" />{{ m.whatIf }}</button>
    </nav>

    <PlanNameDialog
      :open="naming"
      :title="m.createTitle"
      :body="m.createBody(`${curriculum.programCode} ${curriculum.cohortYear}`)"
      :submit="m.create"
      initial=""
      :busy="busy"
      :error="dialogError"
      @close="naming = false"
      can-generate
      @save="create"
      @generate="router.push(generatorNaming($event))"
    />
    <DeletePlanDialog :open="deleting" :name="name" :busy="busy" :error="dialogError" @close="deleting = false" @confirm="confirmDelete" />
  </div>
</template>

<style scoped>
.plan-switch { min-width: 0; }
.plan-switch .switch-trigger { display: none; }
.plan-tabs { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; min-width: 0; }
.plan-tabs a, .plan-tabs button {
  display: inline-flex; align-items: center; gap: 8px; min-height: 38px; max-width: 260px; padding: 0 12px; white-space: nowrap; border: 0; border-radius: var(--r-sm); background: none;
  font: inherit; font-weight: 600; font-size: var(--fs-md); color: var(--ink-2); text-decoration: none; cursor: pointer;
  transition: background-color var(--dur-small) var(--ease-out), color var(--dur-small) var(--ease-out);
}
.tab-name { overflow: hidden; text-overflow: ellipsis; }
.plan-tabs a.on { background: var(--surface-3); color: var(--ink); }
.plan-tabs a.disabled, .plan-tabs button:is(:disabled, [aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
.plan-tabs .del { padding: 0 12px; }
.plan-tabs a:focus-visible, .plan-tabs button:focus-visible { outline: 2px solid var(--info); outline-offset: 2px; }
@media (hover: hover) {
  .plan-tabs a:hover:not(.disabled), .plan-tabs button:hover:not(:disabled, [aria-disabled='true']) { background: var(--surface-3); color: var(--ink); }
  .plan-tabs .del:hover:not(:disabled, [aria-disabled='true']) { color: var(--bad); }
}
@media (max-width: 620px) {
  .plan-switch .switch-trigger { display: inline-flex; gap: 4px; width: auto; padding: 0 10px; }
  .plan-tabs { display: none; }
  .plan-tabs.open {
    position: fixed; z-index: 120; display: grid; grid-template-columns: minmax(0, 1fr) auto; width: min(320px, calc(100vw - 16px)); max-height: min(60dvh, var(--room, 100dvh)); padding: 4px; overflow-y: auto; overscroll-behavior: contain;
    background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r); box-shadow: var(--shadow-lg);
  }
  .plan-tabs a, .plan-tabs .add, .plan-tabs .copy { grid-column: 1 / -1; min-height: 44px; max-width: none; }
  .plan-tabs .del { min-height: 44px; }
  .plan-tabs a:has(+ .del) { grid-column: 1; }
}
</style>
