import { prefersReducedMotion } from '../motion.js';

export type Snapshot = Map<string, DOMRect>;

const EDGE_DEPTH_PER_SCROLL_PX = 5;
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
  const travel = new Map(placed.map(({ el, now }) => [el, offsetFrom(before.get(el.dataset.flip!), now)]));
  placed.forEach(({ el, now }) => settle(el, now, before.has(el.dataset.flip!), beyondParent(el, travel), lift));
}

interface Offset {
  dx: number;
  dy: number;
}

const offsetFrom = (was: DOMRect | undefined, now: DOMRect): Offset => (was ? { dx: was.left - now.left, dy: was.top - now.top } : { dx: 0, dy: 0 });

function beyondParent(el: HTMLElement, travel: ReadonlyMap<HTMLElement, Offset>): Offset {
  const own = travel.get(el)!;
  const parent = travel.get(el.parentElement?.closest<HTMLElement>('[data-flip]') ?? el);
  return parent && parent !== own ? { dx: own.dx - parent.dx, dy: own.dy - parent.dy } : own;
}

function settle(el: HTMLElement, now: DOMRect, known: boolean, { dx, dy }: Offset, lift?: Lift): void {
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
  if (!known) {
    el.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: tokenMs('--dur-small'), easing: tokenEasing('--ease-out') });
    return;
  }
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
