import { afterEach, describe, expect, it, vi } from 'vitest';
import { asksForSearch, searchKeyHint } from './shortcut.js';

afterEach(() => document.body.replaceChildren());

function press(init: KeyboardEventInit, target: HTMLElement = document.body): boolean {
  let asked = false;
  const listen = (event: KeyboardEvent) => (asked = asksForSearch(event));
  document.addEventListener('keydown', listen);
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  document.removeEventListener('keydown', listen);
  return asked;
}

function add(tag: string): HTMLElement {
  const element = document.createElement(tag);
  document.body.append(element);
  return element;
}

const SHORTCUTS: KeyboardEventInit[] = [{ key: 'k', ctrlKey: true }, { key: 'K', ctrlKey: true }, { key: 'k', metaKey: true }, { key: '/' }];

describe('asksForSearch', () => {
  it.each(SHORTCUTS)('takes %o', (init) => {
    expect(press(init)).toBe(true);
  });

  it.each<KeyboardEventInit>([{ key: 'k' }, { key: 'k', ctrlKey: true, shiftKey: true }, { key: 'k', ctrlKey: true, altKey: true }, { key: 'k', ctrlKey: true, metaKey: true }, { key: '/', ctrlKey: true }])('leaves %o alone', (init) => {
    expect(press(init)).toBe(false);
  });

  it.each(['input', 'textarea', 'select'])('steals no key from a focused %s', (tag) => {
    const field = add(tag);
    for (const init of SHORTCUTS) expect(press(init, field)).toBe(false);
  });

  it('stays closed while another dialog is open', () => {
    add('dialog').setAttribute('open', '');
    expect(press({ key: 'k', ctrlKey: true })).toBe(false);
  });

  it('leaves a key that a control has already used', () => {
    const control = add('button');
    control.addEventListener('keydown', (event) => event.preventDefault());
    expect(press({ key: '/' }, control)).toBe(false);
  });
});

describe('searchKeyHint', () => {
  it.each([['MacIntel', '⌘K'], ['Linux x86_64', 'Ctrl K'], ['Win32', 'Ctrl K']])('names the key of %s', (platform, hint) => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
    expect(searchKeyHint()).toBe(hint);
  });
});
