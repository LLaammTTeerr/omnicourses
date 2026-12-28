import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import { prefersReducedMotion } from '../motion.js';

const FOLLOW_MS = 110;
const FRAME_MS = 1000 / 60;
const SETTLED = 0.0004;
const INTRO_MS = 1500;
const SHORTEST_STAGE_PX = 480;

export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));
export const mix = (from: number, to: number, t: number): number => from + (to - from) * t;
export const span = (value: number, from: number, to: number): number => clamp((value - from) / (to - from));
const easeInOut = (t: number): number => t * t * (3 - 2 * t);
export const eased = (value: number, from: number, to: number): number => easeInOut(span(value, from, to));

export function follow(from: number, to: number, elapsedMs: number): number {
  const next = to + (from - to) * Math.exp(-elapsedMs / FOLLOW_MS);
  return Math.abs(to - next) < SETTLED ? to : next;
}

export function useScrollProgress(target: Ref<HTMLElement | null>): Ref<number> {
  const progress = ref(0);
  let frame = 0;
  let last = 0;

  const goal = (): number => {
    const el = target.value;
    if (!el) return 0;
    const room = el.offsetHeight - window.innerHeight;
    return room > 0 ? clamp(-el.getBoundingClientRect().top / room) : 0;
  };

  const step = (now: number): void => {
    const to = goal();
    progress.value = follow(progress.value, to, last ? now - last : FRAME_MS);
    const settled = progress.value === to;
    last = settled ? 0 : now;
    frame = settled ? 0 : requestAnimationFrame(step);
  };

  const wake = (): void => {
    if (!frame) frame = requestAnimationFrame(step);
  };

  onMounted(() => {
    progress.value = goal();
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', wake);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener('scroll', wake);
    window.removeEventListener('resize', wake);
  });
  return progress;
}

export function useCalm(): Ref<boolean> {
  const wantsCalm = (): boolean => prefersReducedMotion() || window.innerHeight < SHORTEST_STAGE_PX;
  const calm = ref(wantsCalm());
  let width = window.innerWidth;
  const recheck = (): void => {
    if (window.innerWidth === width) return;
    width = window.innerWidth;
    calm.value = wantsCalm();
  };
  onMounted(() => window.addEventListener('resize', recheck));
  onBeforeUnmount(() => window.removeEventListener('resize', recheck));
  return calm;
}

export function useIntro(): Ref<number> {
  const shown = ref(prefersReducedMotion() ? 1 : 0);
  let frame = 0;
  onMounted(() => {
    if (shown.value === 1) return;
    let begin = 0;
    const step = (now: number): void => {
      begin ||= now;
      shown.value = eased(now - begin, 0, INTRO_MS);
      if (shown.value < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  });
  onBeforeUnmount(() => cancelAnimationFrame(frame));
  return shown;
}

export function useSize(target: Ref<HTMLElement | null>): { width: Ref<number>; height: Ref<number> } {
  const width = ref(0);
  const height = ref(0);
  let watcher: ResizeObserver | undefined;
  const observe = (el: HTMLElement | null): void => {
    watcher?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = (): void => {
      width.value = el.clientWidth;
      height.value = el.clientHeight;
    };
    watcher = new ResizeObserver(measure);
    watcher.observe(el);
    measure();
  };
  watch(target, observe, { flush: 'post' });
  onBeforeUnmount(() => watcher?.disconnect());
  return { width, height };
}
