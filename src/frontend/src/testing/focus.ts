import { userEvent } from 'vitest/browser';
import { hung, status } from './fetch.js';

export function describeElement(el: Element | null): string {
  if (!el) return 'nothing';
  if (el === document.body) return 'body';
  return el.getAttribute('data-test') || el.id || el.tagName.toLowerCase();
}

export const focused = (): string => describeElement(document.activeElement);

export async function pressEnterOn(el: Element): Promise<void> {
  (el as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
}

export function failingFirst(times = 1) {
  let calls = 0;
  return (init: RequestInit | undefined) => (calls++ < times ? status(500)() : hung(init));
}
