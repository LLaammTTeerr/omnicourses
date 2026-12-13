import { onBeforeUnmount, onMounted, type Ref } from 'vue';

export const TOP_BAR_HEIGHT = '--topbar-height';

export function useTopBarHeight(bar: Readonly<Ref<HTMLElement | null>>): void {
  const root = document.documentElement;
  let observer: ResizeObserver | undefined;
  onMounted(() => {
    const element = bar.value;
    if (!element || typeof ResizeObserver !== 'function') return;
    observer = new ResizeObserver(() => root.style.setProperty(TOP_BAR_HEIGHT, `${element.getBoundingClientRect().height}px`));
    observer.observe(element);
  });
  onBeforeUnmount(() => {
    if (!observer) return;
    observer.disconnect();
    root.style.removeProperty(TOP_BAR_HEIGHT);
  });
}
