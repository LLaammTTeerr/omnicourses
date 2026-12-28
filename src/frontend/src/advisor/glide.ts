import { leavingCopy } from '../components/leaving-copy.js';
import { prefersReducedMotion } from '../motion.js';
import { tokenEasing, tokenMs } from '../plans/flip.js';

const canAnimate = (element: HTMLElement): boolean => typeof element.animate === 'function' && !prefersReducedMotion();

export function glideFrom(before: DOMRect, element: HTMLElement): void {
  if (!canAnimate(element)) return;
  const now = element.getBoundingClientRect();
  element.animate([{ transform: `translate(${before.left - now.left}px, ${before.top - now.top}px)` }, { transform: 'none' }], {
    duration: tokenMs('--dur-large'),
    easing: tokenEasing('--ease-move'),
  });
}

export function fadeAwayCopy(source: HTMLElement, home: HTMLElement): void {
  if (!canAnimate(source)) return;
  const { left, top, width, height } = source.getBoundingClientRect();
  const copy = source.cloneNode(false) as HTMLElement;
  copy.append(...leavingCopy(source));
  copy.inert = true;
  Object.assign(copy.style, { position: 'fixed', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, minHeight: '0', margin: '0' });
  home.append(copy);
  copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: tokenMs('--dur-small'), easing: tokenEasing('--ease-out'), fill: 'forwards' }).finished.finally(() => copy.remove());
}
