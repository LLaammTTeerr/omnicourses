import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import StatusRegion from './StatusRegion.vue';

const GAP = '22px';
const BLOCK = '40px';
const MESSAGE = 'Không có môn nào khớp.';

const shown = ref(false);
const block = () => h('div', { style: { height: BLOCK } });
const message = () => h('p', { style: { margin: '6px 0', padding: '10px' } }, MESSAGE);
const layout = (middle: () => ReturnType<typeof h> | null) =>
  defineComponent({ setup: () => () => h('div', { style: { display: 'grid', gap: GAP } }, [block(), middle(), block()]) });

const Wrapped = layout(() => h(StatusRegion, null, () => (shown.value ? message() : null)));
const Bare = layout(() => (shown.value ? message() : null));

describe('StatusRegion in a real browser', () => {
  const mounted: VueWrapper[] = [];
  const heightOf = (component: ReturnType<typeof layout>) => {
    const w = mount(component, { attachTo: document.body });
    mounted.push(w);
    return () => (w.element as HTMLElement).getBoundingClientRect().height;
  };
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount());
    shown.value = false;
  });

  it('takes no room in a grid with gaps while empty, and the room of its message once it holds one', async () => {
    const wrapped = heightOf(Wrapped);
    const bare = heightOf(Bare);
    expect(wrapped()).toBe(bare());
    shown.value = true;
    await nextTick();
    expect(wrapped()).toBe(bare());
    expect(document.querySelector('[role="status"]')?.textContent).toBe(MESSAGE);
  });
});
