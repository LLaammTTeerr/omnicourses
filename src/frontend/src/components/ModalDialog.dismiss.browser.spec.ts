import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { defineComponent, h, reactive, ref } from 'vue';
import '../styles.css';
import ModalDialog from './ModalDialog.vue';

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 780 };
const DRAWER_MAX_WIDTH = 512;
const ROUNDING_PX = 1;
const BACKDROP_POINT = { clientX: 10, clientY: 10 };

type DialogProps = Partial<InstanceType<typeof ModalDialog>['$props']>;

const state = reactive({ open: false, closes: 0, name: 'Đại số thử' as string | null });
const props = ref<DialogProps>({});

const Parent = defineComponent(() => () => [
  h('button', { type: 'button', id: 'opener', onClick: () => (state.open = true) }, 'Mở'),
  h(
    ModalDialog,
    {
      open: state.open,
      labelledby: 'zz-title',
      title: 'Hộp thử',
      ...props.value,
      onClose: () => {
        state.closes++;
        state.open = false;
        state.name = null;
      },
    },
    () => [h('p', { id: 'zz-text' }, state.name!.toUpperCase()), h('input', { id: 'zz-input', 'aria-label': 'zz-input' })],
  ),
]);

const dialog = () => document.querySelector('dialog')!;
const box = () => dialog().getBoundingClientRect();
const settled = () => Promise.allSettled(dialog().getAnimations().map((animation) => animation.finished));

function press(target: Element, point: { clientX: number; clientY: number }): void {
  target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, ...point }));
}
function release(target: Element, point: { clientX: number; clientY: number }): void {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, ...point }));
}
function clickBackdrop(): void {
  press(dialog(), BACKDROP_POINT);
  release(dialog(), BACKDROP_POINT);
}
async function open(given: DialogProps = {}): Promise<void> {
  props.value = given;
  await page.getByRole('button', { name: 'Mở' }).click();
  await expect.poll(() => dialog().open).toBe(true);
  await settled();
}

describe('leaving a ModalDialog', () => {
  let host: HTMLDivElement;

  beforeEach(async () => {
    Object.assign(state, { open: false, closes: 0, name: 'Đại số thử' });
    props.value = {};
    await page.viewport(DESKTOP.width, DESKTOP.height);
    host = document.body.appendChild(document.createElement('div'));
    mount(Parent, { attachTo: host, global: { plugins: [createPinia()] } });
  });
  afterEach(() => host.remove());

  it('closes on a real click on the backdrop and gives the focus back to its opener', async () => {
    await open();
    await userEvent.click(document.documentElement, { position: { x: 10, y: 400 }, force: true });
    await expect.poll(() => state.closes).toBe(1);
    expect(dialog().open).toBe(false);
    expect(document.activeElement?.id).toBe('opener');
  });

  it.each<[string, DialogProps]>([
    ['an alert', { role: 'alertdialog' }],
    ['a busy dialog', { busy: true }],
    ['a form with unsaved input', { dirty: true }],
  ])('keeps %s open on a click outside', async (_, given) => {
    await open(given);
    clickBackdrop();
    expect(state.closes).toBe(0);
  });

  it('still closes a form with unsaved input on Escape', async () => {
    await open({ dirty: true });
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => state.closes).toBe(1);
  });

  it('ignores a click on its own padding, and a drag that starts or ends inside', async () => {
    await open();
    const { left, top } = box();
    const inside = { clientX: left + 4, clientY: top + 4 };
    press(dialog(), inside);
    release(dialog(), inside);
    press(document.querySelector('#zz-input')!, inside);
    release(dialog(), BACKDROP_POINT);
    press(dialog(), BACKDROP_POINT);
    release(dialog(), inside);
    expect(state.closes).toBe(0);
  });

  it('keeps a picture of its content while it leaves, even when the parent has dropped the data', async () => {
    await open();
    document.querySelector<HTMLInputElement>('#zz-input')!.value = 'đã gõ';
    const { height } = box();
    clickBackdrop();
    await expect.poll(() => dialog().open).toBe(false);
    expect(document.querySelector('#zz-text')).toBeNull();
    const leaving = dialog().getAnimations().length > 0;
    if (leaving) {
      expect(dialog().textContent).toContain('ĐẠI SỐ THỬ');
      expect(dialog().querySelector('input')!.value).toBe('đã gõ');
      expect(Math.abs(dialog().offsetHeight - height)).toBeLessThanOrEqual(ROUNDING_PX);
      expect(dialog().inert).toBe(true);
    }
    await expect.poll(() => dialog().childElementCount).toBe(0);
    expect(getComputedStyle(dialog()).display).toBe('none');
    expect(dialog().inert).toBe(false);
  });

  it('can be opened again while it is still leaving', async () => {
    await open();
    clickBackdrop();
    await expect.poll(() => dialog().open).toBe(false);
    state.name = 'Giải tích thử';
    state.open = true;
    await expect.poll(() => dialog().open).toBe(true);
    await settled();
    expect(document.querySelectorAll('dialog input')).toHaveLength(1);
    expect(document.querySelector('#zz-text')!.textContent).toBe('GIẢI TÍCH THỬ');
    expect(getComputedStyle(dialog()).opacity).toBe('1');
  });

  it('is a full-height panel on the right of a desktop, and a sheet at the bottom of a phone', async () => {
    await open({ variant: 'drawer' });
    expect(box()).toMatchObject({ right: DESKTOP.width, top: 0, bottom: DESKTOP.height, width: DRAWER_MAX_WIDTH });
    await page.viewport(PHONE.width, PHONE.height);
    await expect.poll(() => box().width).toBe(PHONE.width);
    await settled();
    expect(box().bottom).toBeCloseTo(PHONE.height, 1);
    expect(box().height).toBeLessThan(PHONE.height / 2);
  });
});
