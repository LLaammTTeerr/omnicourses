import { onBeforeUnmount, onMounted, type Ref } from 'vue';

export const TOP_BAR_HEIGHT = '--topbar-height';

export function useTopBarHeight(bar: Readonly<Ref<HTMLElement | null>>): void {
  const root = document.documentElement;
  let observer: ResizeObserver | undefined;
  let pendingFrame = 0;
  const writeHeightNextFrame = (element: HTMLElement) => {
    cancelAnimationFrame(pendingFrame);
    pendingFrame = requestAnimationFrame(() => root.style.setProperty(TOP_BAR_HEIGHT, `${element.getBoundingClientRect().height}px`));
  };
  onMounted(() => {
    const element = bar.value;
    if (!element || typeof ResizeObserver !== 'function') return;
    observer = new ResizeObserver(() => writeHeightNextFrame(element));
    observer.observe(element);
  });
  onBeforeUnmount(() => {
    if (!observer) return;
    observer.disconnect();
    cancelAnimationFrame(pendingFrame);
    root.style.removeProperty(TOP_BAR_HEIGHT);
  });
}
