import { computed, onBeforeUnmount, ref, watch, type CSSProperties, type Ref } from 'vue';

const EDGE_MARGIN_PX = 8;
const GAP_PX = 6;

interface PopoverSize {
  heightPx: number;
  minWidthPx: number;
}

export function usePopover(root: Readonly<Ref<HTMLElement | null>>, size: PopoverSize) {
  const open = ref(false);
  const position = ref<CSSProperties>({});

  function measure(): void {
    const box = root.value?.getBoundingClientRect();
    if (!box) return;
    const coveredBelow = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0;
    const roomBelow = window.innerHeight - coveredBelow - box.bottom;
    const opensUp = roomBelow < size.heightPx && box.top > roomBelow;
    const rightmost = window.innerWidth - Math.max(box.width, size.minWidthPx) - EDGE_MARGIN_PX;
    const room = (opensUp ? box.top : roomBelow) - GAP_PX - EDGE_MARGIN_PX;
    position.value = {
      ...(opensUp ? { bottom: `${window.innerHeight - box.top + GAP_PX}px` } : { top: `${box.bottom + GAP_PX}px` }),
      left: `${Math.max(EDGE_MARGIN_PX, Math.min(box.left, rightmost))}px`,
      width: `${Math.max(box.width, size.minWidthPx)}px`,
      '--room': `${room}px`,
      transformOrigin: opensUp ? 'bottom left' : 'top left',
    } as CSSProperties;
  }

  function show(): void {
    measure();
    open.value = true;
  }
  function hide(): void {
    open.value = false;
  }

  function hideOnPressOutside(event: Event): void {
    if (!root.value?.contains(event.target as Node)) hide();
  }
  function listen(on: boolean): void {
    const method = on ? 'addEventListener' : 'removeEventListener';
    document[method]('pointerdown', hideOnPressOutside, true);
    window[method]('resize', measure);
    window[method]('scroll', measure, true);
  }
  watch(open, listen);
  onBeforeUnmount(() => listen(false));

  return { open: computed(() => open.value), position: computed(() => position.value), show, hide };
}
