import { defineStore } from 'pinia';
import { ref } from 'vue';
import { readStored, writeStored } from '../browser-storage.js';

const SIDEBAR_STORAGE_KEY = 'omnicourse.sidebar';

export const SIDEBAR_KEY = '[';

export const useSidebar = defineStore('sidebar', () => {
  const mini = ref(readStored(SIDEBAR_STORAGE_KEY) === 'mini');

  function toggle(): void {
    mini.value = !mini.value;
    writeStored(SIDEBAR_STORAGE_KEY, mini.value ? 'mini' : 'full');
  }

  return { mini, toggle };
});

export function isSidebarKey(event: KeyboardEvent): boolean {
  if (event.key !== SIDEBAR_KEY || event.ctrlKey || event.metaKey || event.altKey) return false;
  if (document.querySelector('dialog[open]')) return false;
  if (document.activeElement?.closest('[role="listbox"], [aria-expanded="true"]')) return false;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return true;
  return !(
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="listbox"], [aria-expanded="true"]')
  );
}
