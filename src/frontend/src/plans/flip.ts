import { prefersReducedMotion } from '../motion.js';

export type Snapshot = Map<string, DOMRect>;

const EDGE_DEPTH_PER_SCROLL_PX = 5;
const STRIP_EDGE_PX = 48;
const MS_PER_SECOND = 1000;
export const LIFT_SCALE = 1.03;

const token = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function tokenMs(name: string): number {
  const value = token(name);
  const amount = parseFloat(value) || 0;
  return value.endsWith('ms') ? amount : amount * MS_PER_SECOND;
}

export const tokenEasing = (name: string): string => token(name) || 'linear';

export const reducedMotion = prefersReducedMotion;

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
        { transform: `translate(${lift.rect.left - now.left}px, ${lift.rect.top - now.top}px) scale(${LIFT_SCALE})`, boxShadow: 'var(--shadow-lg)', zIndex: 5 },
        { transform: 'none', boxShadow: 'none', zIndex: 5 },
      ],
      { duration: tokenMs('--dur-spring'), easing: tokenEasing('--ease-spring') },
    );
    return;
  }
  if (!was) {
    el.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: tokenMs('--dur-small'), easing: tokenEasing('--ease-out') });
    return;
  }
  const dx = was.left - now.left;
  const dy = was.top - now.top;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
  el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: tokenMs('--dur-medium'), easing: tokenEasing('--ease-move') });
}

export function edgeScroll(clientY: number, viewport = window.innerHeight, edge = 80, overBin = false): number {
  if (overBin) return 0;
  let by = 0;
  if (clientY < edge) by = -Math.ceil((edge - clientY) / EDGE_DEPTH_PER_SCROLL_PX);
  else if (clientY > viewport - edge) by = Math.ceil((clientY - viewport + edge) / EDGE_DEPTH_PER_SCROLL_PX);
  if (by) window.scrollBy(0, by);
  return by;
}

export function stripScroll(clientX: number, clientY: number, strip: HTMLElement | null): number {
  if (!strip) return 0;
  const { left, right, top, bottom } = strip.getBoundingClientRect();
  if (clientY < top || clientY > bottom || clientX < left || clientX > right) return 0;
  let by = 0;
  if (clientX < left + STRIP_EDGE_PX) by = -Math.ceil((left + STRIP_EDGE_PX - clientX) / EDGE_DEPTH_PER_SCROLL_PX);
  else if (clientX > right - STRIP_EDGE_PX) by = Math.ceil((clientX - right + STRIP_EDGE_PX) / EDGE_DEPTH_PER_SCROLL_PX);
  if (by) strip.scrollLeft += by;
  return by;
}
