import { ref } from 'vue';
import { onBeforeRouteLeave, type RouteLocationRaw, type Router } from 'vue-router';
import { HttpError, statusOf } from '../api.js';
import { useAttempt } from '../async-load.js';
import { useAuth } from '../auth/store.js';
import { useMessages } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { deletePlan } from './api.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { PLANNER_MESSAGES } from './messages.js';

export const PLAN_NAME_MAX_CODE_POINTS = 100;

export const isPlanLimit = (e: unknown): boolean => e instanceof HttpError && e.code === 'plan_limit_reached';

export const fitPlanName = (name: string): string => Array.from(name).slice(0, PLAN_NAME_MAX_CODE_POINTS).join('');

export const generatorNaming = (name: string): RouteLocationRaw => ({ name: 'plan-generate', state: { planName: name } });

export function nameTypedForGenerator({ options }: Router): string {
  const typed: unknown = options.history.state?.planName;
  return typeof typed === 'string' ? fitPlanName(typed) : '';
}

export async function deletePlanIfThere(id: string): Promise<void> {
  try {
    await deletePlan(id);
  } catch (e) {
    if (statusOf(e) !== 404) throw e;
  }
}

export function usePlanActions(dialogOpen: () => boolean) {
  const auth = useAuth();
  const toast = useToast();
  const m = useMessages(PLANNER_MESSAGES);
  const generatorText = useMessages(GENERATOR_MESSAGES);
  const limitReached = ref(false);
  const { busy, error: dialogError, clearError: clearDialogError, run } = useAttempt(() => (limitReached.value ? generatorText.value.planLimit : m.value.actionFailed));

  function attempt(what: string, action: () => Promise<void>): Promise<boolean> {
    limitReached.value = false;
    return run(what, () => action().catch((e: unknown) => {
      limitReached.value = isPlanLimit(e);
      throw e;
    }));
  }

  async function attemptOrToast(what: string, action: () => Promise<void>): Promise<void> {
    const done = await attempt(what, action);
    if (!done && dialogError.value) toast.show(dialogError.value);
  }

  onBeforeRouteLeave(() => !(busy.value && dialogOpen()) || !auth.signedIn);

  return { busy, dialogError, clearDialogError, attempt, attemptOrToast };
}
