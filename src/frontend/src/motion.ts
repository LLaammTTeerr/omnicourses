import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue';

const SHAKE_CLASS = 'shake';
const STEP_IN_CLASS = 'step-in';

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function playOnce(element: HTMLElement | null | undefined, className: string): void {
  if (!element || prefersReducedMotion()) return;
  element.classList.remove(className);
  element.getBoundingClientRect();
  element.classList.add(className);
  const settle = (event: AnimationEvent): void => {
    if (event.target !== element) return;
    element.classList.remove(className);
    element.removeEventListener('animationend', settle);
  };
  element.addEventListener('animationend', settle);
}

export const shake = (element: HTMLElement | null | undefined): void => playOnce(element, SHAKE_CLASS);

export function stepIn(element: HTMLElement | null | undefined, forward: boolean): void {
  element?.style.setProperty('--step-from', forward ? '1' : '-1');
  playOnce(element, STEP_IN_CLASS);
}

export interface OptimisticFailure {
  error: unknown;
}

export interface Optimistic<T> {
  value: ComputedRef<T>;
  pending: ComputedRef<boolean>;
  run: (next: T, action: () => Promise<unknown>) => Promise<OptimisticFailure | null>;
}

export function useOptimistic<T>(serverValue: () => T): Optimistic<T> {
  const guess = shallowRef<{ value: T } | null>(null);
  let newest = 0;
  const value = computed(() => (guess.value ? guess.value.value : serverValue()));
  const pending = computed(() => guess.value !== null);

  async function run(next: T, action: () => Promise<unknown>): Promise<OptimisticFailure | null> {
    const mine = ++newest;
    guess.value = { value: next };
    try {
      await action();
      return null;
    } catch (error) {
      return { error };
    } finally {
      if (mine === newest) guess.value = null;
    }
  }

  return { value, pending, run };
}

const COUNT_UP_MS = 1100;
const COUNT_UP_DELAY_MS = 100;
const EXPONENT = 10;
const easeOut = (progress: number): number => 1 - 2 ** (-EXPONENT * progress);

export interface CountUpOptions {
  duration?: number | undefined;
}

export function useCountUp(target: MaybeRefOrGetter<number | null>, { duration = COUNT_UP_MS }: CountUpOptions = {}): Readonly<Ref<number>> {
  const still = prefersReducedMotion();
  const shown = ref(still ? (toValue(target) ?? 0) : 0);
  let started = still;
  let frame = 0;

  function count(to: number): void {
    started = true;
    const from = performance.now();
    const step = (now: number): void => {
      const progress = Math.min(1, Math.max(0, now - from - COUNT_UP_DELAY_MS) / duration);
      shown.value = progress === 1 ? to : to * easeOut(progress);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function follow(to: number | null): void {
    if (to === null) return;
    if (!started) {
      count(to);
      return;
    }
    cancelAnimationFrame(frame);
    shown.value = to;
  }

  onMounted(() => {
    if (!started) follow(toValue(target));
    watch(() => toValue(target), follow);
  });
  onBeforeUnmount(() => cancelAnimationFrame(frame));
  return shown;
}
