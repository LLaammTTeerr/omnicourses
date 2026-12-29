import { onBeforeUnmount, onMounted } from 'vue';
import { onApple } from '../components/key-hint.js';
import { takesTyping } from '../focus.js';
import { useSearch } from './store.js';

export const SEARCH_ARIA_SHORTCUTS = 'Control+K Meta+K /';
export const searchKeyHint = (): string => (onApple() ? '⌘K' : 'Ctrl K');

export function isSearchChord(event: KeyboardEvent): boolean {
  return event.key.toLowerCase() === 'k' && event.ctrlKey !== event.metaKey && !event.altKey && !event.shiftKey;
}

const isSlash = (event: KeyboardEvent): boolean => event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey;

export function asksForSearch(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || takesTyping(event.target) || document.querySelector('dialog[open]')) return false;
  return isSearchChord(event) || isSlash(event);
}

export function useSearchShortcut(available: () => boolean): void {
  const search = useSearch();

  function onKey(event: KeyboardEvent): void {
    if (!available() || !asksForSearch(event)) return;
    event.preventDefault();
    search.show();
  }

  onMounted(() => document.addEventListener('keydown', onKey));
  onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
}
