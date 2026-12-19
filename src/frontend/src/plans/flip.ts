export type Snapshot = Map<string, DOMRect>;

export const FLIP_MS = 440;
const FADE_IN_MS = 240;
const GLIDE_MS = 320;
const EDGE_DEPTH_PER_SCROLL_PX = 5;
export const SETTLE_EASING = 'cubic-bezier(.2, .8, .2, 1)';

export const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function snapshot(root: ParentNode | null): Snapshot {
  const rects: Snapshot = new Map();
  root?.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => rects.set(el.dataset.flip!, el.getBoundingClientRect()));
  return rects;
}

export interface Lift {
  flip: string;
  rect: DOMRect;
}

export function play(root: ParentNode | null, before: Snapshot, lift?: Lift): void {
  if (!root || reducedMotion()) return;
  const placed = [...root.querySelectorAll<HTMLElement>('[data-flip]')]
    .filter((el) => typeof el.animate === 'function')
    .map((el) => ({ el, now: el.getBoundingClientRect() }));
  placed.forEach(({ el, now }) => settle(el, now, before.get(el.dataset.flip!), lift));
}

function settle(el: HTMLElement, now: DOMRect, was: DOMRect | undefined, lift?: Lift): void {
  if (lift && el.dataset.flip === lift.flip) {
    el.animate(
      [
        { transform: `translate(${lift.rect.left - now.left}px, ${lift.rect.top - now.top}px) scale(1.05)`, boxShadow: 'var(--shadow-lg)', zIndex: 5 },
        { transform: 'none', boxShadow: 'none', zIndex: 5 },
      ],
      { duration: FLIP_MS, easing: 'cubic-bezier(.3, 1.25, .4, 1)' },
    );
    return;
  }
  if (!was) {
    el.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: FADE_IN_MS, easing: SETTLE_EASING });
    return;
  }
  const dx = was.left - now.left;
  const dy = was.top - now.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: GLIDE_MS, easing: SETTLE_EASING });
}

export function edgeScroll(clientY: number, viewport = window.innerHeight, edge = 80, overBin = false): number {
  if (overBin) return 0;
  let by = 0;
  if (clientY < edge) by = -Math.ceil((edge - clientY) / EDGE_DEPTH_PER_SCROLL_PX);
  else if (clientY > viewport - edge) by = Math.ceil((clientY - viewport + edge) / EDGE_DEPTH_PER_SCROLL_PX);
  if (by) window.scrollBy(0, by);
  return by;
}
