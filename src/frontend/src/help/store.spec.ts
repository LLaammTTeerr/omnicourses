import { afterEach, describe, expect, it } from 'vitest';
import { asksForHelp } from './store.js';

afterEach(() => document.body.replaceChildren());

function press(init: KeyboardEventInit, target: HTMLElement = document.body): boolean {
  let asked = false;
  const listen = (event: KeyboardEvent) => (asked = asksForHelp(event));
  document.addEventListener('keydown', listen, { once: true });
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  return asked;
}

function add(tag: string): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

describe('asksForHelp', () => {
  it('takes ? on any keyboard layout', () => {
    expect(press({ key: '?', shiftKey: true })).toBe(true);
    expect(press({ key: '?' })).toBe(true);
  });

  it('leaves ? alone in a field, with a modifier and under an open dialog', () => {
    expect(press({ key: '?' }, add('input'))).toBe(false);
    expect(press({ key: '?', ctrlKey: true })).toBe(false);
    add('dialog').setAttribute('open', '');
    expect(press({ key: '?' })).toBe(false);
  });
});
