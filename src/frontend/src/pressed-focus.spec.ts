import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useFocusOnPress } from './pressed-focus.js';

const press = (element: Element) => element.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
const click = (element: Element) => element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

function drawn(onMousedown?: (event: Event) => void) {
  const seen = vi.fn();
  const Page = defineComponent({
    setup: () => {
      useFocusOnPress();
      return () => h('div', [h('button', { onMousedown, onClick: () => seen(document.activeElement?.tagName) }, [h('span', 'Open')]), h('p', 'Text')]);
    },
  });
  return { w: mount(Page, { attachTo: document.body }), seen };
}

describe('useFocusOnPress, for Safari, which does not focus a button that is clicked', () => {
  it('focuses the clicked button before its own handler runs', () => {
    const { w, seen } = drawn();
    const label = w.get('span').element;
    press(label);
    click(label);
    expect(seen).toHaveBeenCalledWith('BUTTON');
    expect(document.activeElement).toBe(w.get('button').element);
  });

  it('leaves focus alone when the button refuses it, or the press ended elsewhere', () => {
    const { w } = drawn((event) => event.preventDefault());
    const button = w.get('button').element;
    press(button);
    click(button);
    expect(document.activeElement).toBe(document.body);
    press(w.get('p').element);
    click(button);
    expect(document.activeElement).toBe(document.body);
  });
});
