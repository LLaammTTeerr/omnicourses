import { mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { usePopover } from './popover.js';

const BAR_PX = 98;
const BOTTOM_PX = window.innerHeight - 230;

function placed() {
  let popover!: ReturnType<typeof usePopover>;
  const Host = defineComponent(() => {
    const root = ref<HTMLElement | null>(null);
    popover = usePopover(root, { heightPx: 220, minWidthPx: 180 });
    return () => h('div', { ref: root });
  });
  const wrapper = mount(Host);
  wrapper.element.getBoundingClientRect = () => ({ top: BOTTOM_PX - 40, bottom: BOTTOM_PX, left: 30, width: 160 }) as DOMRect;
  popover.show();
  const style = popover.position.value;
  wrapper.unmount();
  return style;
}

describe('usePopover', () => {
  afterEach(() => {
    document.documentElement.style.scrollPaddingBottom = '';
  });

  it('opens below its field when the list fits there', () => {
    expect(placed()).toMatchObject({ top: `${BOTTOM_PX + 6}px` });
  });

  it('opens above its field when a bar fixed to the bottom of the screen would cover the list', () => {
    document.documentElement.style.scrollPaddingBottom = `${BAR_PX}px`;
    const style = placed();
    expect(style).not.toHaveProperty('top');
    expect(style).toHaveProperty('bottom', `${window.innerHeight - BOTTOM_PX + 46}px`);
  });
});
