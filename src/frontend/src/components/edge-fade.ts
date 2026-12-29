import type { Directive } from 'vue';

const SCROLL_ROUNDING = 1;
const watched = new WeakMap<HTMLElement, () => void>();

function markHiddenSides(row: HTMLElement): void {
  const hidden = row.scrollWidth - row.clientWidth;
  row.classList.toggle('more-left', row.scrollLeft > SCROLL_ROUNDING);
  row.classList.toggle('more-right', hidden - row.scrollLeft > SCROLL_ROUNDING);
}

export const vEdgeFade: Directive<HTMLElement, void> = {
  mounted(row) {
    if (typeof ResizeObserver !== 'function') return;
    const update = (): void => markHiddenSides(row);
    const sizes = new ResizeObserver(update);
    sizes.observe(row);
    for (const child of row.children) sizes.observe(child);
    row.addEventListener('scroll', update, { passive: true });
    watched.set(row, () => sizes.disconnect());
  },
  updated: markHiddenSides,
  unmounted: (row) => watched.get(row)?.(),
};
