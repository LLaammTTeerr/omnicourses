import { expect } from 'vitest';
import { userEvent } from 'vitest/browser';

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const nameOf = (element: Element): string => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')} "${element.textContent?.trim().slice(0, 30) ?? ''}"`;

function boxOf(element: Element): string {
  if (element instanceof HTMLElement) return [element.offsetLeft, element.offsetTop, element.offsetWidth, element.offsetHeight].join(' ');
  if (!(element instanceof SVGGraphicsElement)) return '';
  const { x, y, width, height } = element.getBBox();
  return [x, y, width, height].map((value) => value.toFixed(1)).join(' ');
}

export const layoutOf = (root: Element): Map<Element, string> => new Map([root, ...root.querySelectorAll('*')].map((element) => [element, boxOf(element)]));

export function movedSince(before: ReadonlyMap<Element, string>): string[] {
  return [...before].flatMap(([element, box]) => (boxOf(element) === box ? [] : [`${nameOf(element)}: ${box} -> ${element.isConnected ? boxOf(element) : 'gone'}`]));
}

export async function settledLayout(root: Element): Promise<Map<Element, string>> {
  await nextFrame();
  await Promise.all(root.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => undefined)));
  await nextFrame();
  return layoutOf(root);
}

export async function expectStillUnderThePointer(root: Element, targets: readonly Element[]): Promise<void> {
  expect(targets.length).toBeGreaterThan(0);
  for (const target of targets) {
    const before = await settledLayout(root);
    await userEvent.hover(target, { force: true });
    await settledLayout(root);
    expect(movedSince(before), `hovering ${nameOf(target)}`).toEqual([]);
  }
}
