import { onBeforeUnmount, onMounted } from 'vue';

const PRESSABLE = 'button, a[href], summary';

const pressableAround = (event: Event): HTMLElement | null => (event.target instanceof Element ? event.target.closest<HTMLElement>(PRESSABLE) : null);

export function useFocusOnPress(): void {
  let pressed: HTMLElement | null = null;

  const press = (event: MouseEvent): void => {
    pressed = event.defaultPrevented ? null : pressableAround(event);
  };
  const click = (event: MouseEvent): void => {
    const target = pressed;
    pressed = null;
    if (target && target === pressableAround(event) && document.activeElement !== target) target.focus({ preventScroll: true });
  };

  onMounted(() => {
    document.addEventListener('mousedown', press);
    document.addEventListener('click', click, { capture: true });
  });
  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', press);
    document.removeEventListener('click', click, { capture: true });
  });
}
