import { computed, shallowRef, type ComputedRef } from 'vue';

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
