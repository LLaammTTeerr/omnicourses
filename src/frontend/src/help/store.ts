import { defineStore } from 'pinia';
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { takesTyping } from '../focus.js';

export const HELP_KEY = '?';

export const useHelp = defineStore('help', () => {
  const open = ref(false);

  function show(): void {
    open.value = true;
  }

  function hide(): void {
    open.value = false;
  }

  return { open, show, hide };
});

export function asksForHelp(event: KeyboardEvent): boolean {
  if (event.key !== HELP_KEY || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !event.defaultPrevented && !takesTyping(event.target) && !document.querySelector('dialog[open]');
}

export function useHelpShortcut(available: () => boolean): void {
  const help = useHelp();

  function onKey(event: KeyboardEvent): void {
    if (!available() || !asksForHelp(event)) return;
    event.preventDefault();
    help.show();
  }

  onMounted(() => document.addEventListener('keydown', onKey));
  onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
}
