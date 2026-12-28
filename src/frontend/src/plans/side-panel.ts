import { ref } from 'vue';
import { readStored, writeStored } from '../browser-storage.js';

export type SidePanel = 'courses' | 'check' | 'closed';

const PANEL_KEY = 'oc-planner-rail';
const PANELS: readonly SidePanel[] = ['courses', 'check', 'closed'];
export const STACKED_LAYOUT = '(max-width: 1100px)';

export const isStacked = (): boolean => typeof matchMedia === 'function' && matchMedia(STACKED_LAYOUT).matches;

export function useSidePanel() {
  const stored = readStored(PANEL_KEY);
  const panel = ref<SidePanel>(PANELS.find((known) => known === stored) ?? 'courses');

  function show(next: SidePanel): void {
    panel.value = next;
    writeStored(PANEL_KEY, next);
  }

  return { panel, show };
}
