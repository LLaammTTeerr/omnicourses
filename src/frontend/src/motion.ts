import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue';
import { readStored, writeStored } from './browser-storage.js';

const SHAKE_CLASS = 'shake';

export const prefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function shake(element: HTMLElement | null | undefined): void {
  if (!element || prefersReducedMotion()) return;
  element.classList.remove(SHAKE_CLASS);
  element.getBoundingClientRect();
  element.classList.add(SHAKE_CLASS);
  const settle = (event: AnimationEvent): void => {
    if (event.target !== element) return;
    element.classList.remove(SHAKE_CLASS);
    element.removeEventListener('animationend', settle);
  };
  element.addEventListener('animationend', settle);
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

const COUNT_UP_MS = 800;
const COUNTED_KEY = 'oc-counted:';
const easeOut = (progress: number): number => 1 - (1 - progress) ** 5;

export interface CountUpOptions {
  duration?: number | undefined;
  once?: string | undefined;
}

export function useCountUp(target: MaybeRefOrGetter<number | null>, { duration = COUNT_UP_MS, once }: CountUpOptions = {}): Readonly<Ref<number>> {
  const storedAs = once && COUNTED_KEY + once;
  const still = prefersReducedMotion() || Boolean(storedAs && readStored(storedAs, 'sessionStorage'));
  const shown = ref(still ? (toValue(target) ?? 0) : 0);
  let started = still;
  let frame = 0;

  function count(to: number): void {
    started = true;
    if (storedAs) writeStored(storedAs, '1', 'sessionStorage');
    const from = performance.now();
    const step = (now: number): void => {
      const progress = Math.min(1, Math.max(0, now - from) / duration);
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
