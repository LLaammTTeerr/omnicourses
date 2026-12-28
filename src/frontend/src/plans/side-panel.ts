import { onScopeDispose, readonly, ref } from 'vue';
import { readStored, writeStored } from '../browser-storage.js';

export type SidePanel = 'courses' | 'check' | 'closed';

const PANEL_KEY = 'oc-planner-rail';
const PANELS: readonly SidePanel[] = ['courses', 'check', 'closed'];
export const SHEET_LAYOUT = 'screen and (max-width: 1100px)';

const storedPanel = (): SidePanel => {
  const stored = readStored(PANEL_KEY);
  return PANELS.find((known) => known === stored) ?? 'courses';
};

export function useSidePanel() {
  const layout = typeof matchMedia === 'function' ? matchMedia(SHEET_LAYOUT) : null;
  const sheet = ref(layout?.matches ?? false);
  const panel = ref<SidePanel>(sheet.value ? 'closed' : storedPanel());

  function show(next: SidePanel): void {
    panel.value = next;
    if (!sheet.value) writeStored(PANEL_KEY, next);
  }

  function changeLayout({ matches }: Pick<MediaQueryListEvent, 'matches'>): void {
    sheet.value = matches;
    panel.value = matches ? 'closed' : storedPanel();
  }
  layout?.addEventListener?.('change', changeLayout);
  onScopeDispose(() => layout?.removeEventListener?.('change', changeLayout));

  return { panel, sheet: readonly(sheet), show };
}
