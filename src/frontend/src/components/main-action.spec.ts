import { afterEach, describe, expect, it } from 'vitest';
import { focusFirstEmptyField, pressMainAction } from './main-action.js';

afterEach(() => {
  document.body.innerHTML = '';
});

function press(html: string, from: string, init: KeyboardEventInit = {}): { presses: number; prevented: boolean } {
  document.body.innerHTML = html;
  let presses = 0;
  for (const action of document.querySelectorAll('button')) action.addEventListener('click', () => (presses += 1));
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, 'target', { value: document.querySelector(from) });
  pressMainAction(event);
  return { presses, prevented: event.defaultPrevented };
}

const ACTION = '<button type="button" data-main-action>Go</button>';
const PAGE = `<main tabindex="-1"><h1 tabindex="-1">T</h1><input id="f"><input id="c" type="checkbox"><textarea></textarea><input id="s" role="combobox"><a href="#x">a</a><div role="listbox" tabindex="-1"></div>${ACTION}</main>`;

describe('which Enter presses the main action', () => {
  it.each(['body', 'main', 'h1', '#f', '#c'])('presses it from %s', (from) => {
    expect(press(PAGE, from)).toEqual({ presses: 1, prevented: true });
  });

  it.each(['textarea', '#s', 'a', '[role="listbox"]', 'button'])('leaves Enter to %s', (from) => {
    expect(press(PAGE, from)).toEqual({ presses: 0, prevented: false });
  });

  it.each([{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, { repeat: true }, { isComposing: true }, { keyCode: 229 }, { key: ' ' }])('ignores %o', (init) => {
    expect(press(PAGE, 'body', init).presses).toBe(0);
  });

  it.each([
    '<button data-main-action disabled>Go</button>',
    '<button data-main-action aria-disabled="true">Go</button>',
    '<button data-main-action class="btn danger">Delete</button>',
    '<button data-main-action class="btn leave">Sign out</button>',
    '<button data-main-action class="btn remove">Revoke</button>',
    '<div inert><button data-main-action>Go</button></div>',
    `${ACTION}${ACTION}`,
    '<button>Go</button>',
  ])('presses nothing for %s', (html) => {
    expect(press(html, 'body').presses).toBe(0);
  });

  it('presses only the action of the open dialog', () => {
    const html = `${ACTION}<dialog open><button data-main-action id="in">In</button></dialog>`;
    expect(press(html, 'body').presses).toBe(1);
    expect(press(`${ACTION}<dialog open><p>Sure?</p></dialog>`, 'body').presses).toBe(0);
    expect(press(`<dialog>${ACTION}</dialog>`, 'body').presses).toBe(0);
  });

  it('leaves a form with its own submit button to the browser', () => {
    expect(press(`<form><input id="f"><button type="submit">Save</button></form>${ACTION}`, '#f')).toEqual({ presses: 0, prevented: false });
  });

  it.each([{}, { repeat: true }, { shiftKey: true }])('stops a form from deleting with %o', (init) => {
    expect(press('<form><input id="f"><button type="button">Keep</button><button type="submit" class="btn danger">Delete</button></form>', '#f', init)).toEqual({ presses: 0, prevented: true });
  });
});

describe('the field a form starts on', () => {
  it('is the first empty one', () => {
    document.body.innerHTML = '<form><input id="a" value="x"><input id="b"><input id="c"></form>';
    focusFirstEmptyField(document.querySelector('form'));
    expect(document.activeElement?.id).toBe('b');
  });
});
