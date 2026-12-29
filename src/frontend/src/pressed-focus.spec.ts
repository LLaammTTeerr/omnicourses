import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useFocusOnPress } from './pressed-focus.js';

const SAFARI = 'Apple Computer, Inc.';
const CHROME = 'Google Inc.';

const press = (element: Element, button = 0) => {
  const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button });
  element.dispatchEvent(event);
  return event;
};

function drawn(vendor: string, onMousedown?: (event: Event) => void) {
  vi.spyOn(navigator, 'vendor', 'get').mockReturnValue(vendor);
  const Page = defineComponent({
    setup: () => {
      useFocusOnPress();
      return () => h('div', [h('button', { onMousedown }, [h('span', 'Open')]), h('p', 'Text')]);
    },
  });
  return mount(Page, { attachTo: document.body });
}

afterEach(() => void vi.restoreAllMocks());

describe('useFocusOnPress, for Safari, which does not focus a button that is clicked', () => {
  it('focuses the pressed button at once, and keeps the browser from moving focus to the page', () => {
    const w = drawn(SAFARI);
    expect(press(w.get('span').element).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(w.get('button').element);
    w.unmount();
  });

  it('leaves alone text, another mouse button and a button that handles the press itself', () => {
    const w = drawn(SAFARI, (event) => event.preventDefault());
    press(w.get('button').element);
    expect(press(w.get('p').element).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(document.body);
    w.unmount();
    const plain = drawn(SAFARI);
    expect(press(plain.get('button').element, 2).defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(document.body);
    plain.unmount();
  });

  it('does nothing in a browser that focuses the button itself', () => {
    const w = drawn(CHROME);
    expect(press(w.get('button').element).defaultPrevented).toBe(false);
    w.unmount();
  });
});
