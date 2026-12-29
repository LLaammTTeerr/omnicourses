import { onBeforeUnmount, onMounted } from 'vue';

const PRESSABLE = 'button, a[href], summary';
const PRIMARY_BUTTON = 0;
const LEAVES_FOCUS_BEHIND = /^Apple/;

function focusPressed(event: MouseEvent): void {
  if (event.defaultPrevented || event.button !== PRIMARY_BUTTON || !(event.target instanceof Element)) return;
  const pressed = event.target.closest<HTMLElement>(PRESSABLE);
  if (!pressed) return;
  event.preventDefault();
  if (!pressed.matches(':disabled')) pressed.focus({ preventScroll: true });
}

export function useFocusOnPress(): void {
  if (!LEAVES_FOCUS_BEHIND.test(navigator.vendor)) return;
  onMounted(() => document.addEventListener('mousedown', focusPressed));
  onBeforeUnmount(() => document.removeEventListener('mousedown', focusPressed));
}
