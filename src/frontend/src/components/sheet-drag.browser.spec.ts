import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import '../styles.css';
import ModalDialog from './ModalDialog.vue';

const PHONE = [390, 780] as const;
const DESKTOP = [1280, 800] as const;
const CONTENT = '<p style="height: 400px">Nội dung</p>';
const SLOW_MS = 400;
const FLICK_MS = 50;
const FLICK_PX = 90;

let wrapper: VueWrapper | undefined;
afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

async function openSheet(size: readonly [number, number], props: Record<string, unknown> = {}) {
  await page.viewport(...size);
  wrapper = mount(ModalDialog, { attachTo: document.body, props: { open: true, variant: 'drawer', labelledby: 'sheet-title', title: 'Môn học', ...props }, slots: { default: CONTENT }, global: { plugins: [createPinia()] } });
  const sheet = wrapper.get('dialog').element;
  await Promise.all(sheet.getAnimations().map((animation) => animation.finished));
  const head = wrapper.get('.dialog-head').element as HTMLElement;
  head.setPointerCapture = () => undefined;
  const top = head.getBoundingClientRect().top;
  const pointer = (type: string, dy: number) => new PointerEvent(type, { bubbles: true, isPrimary: true, pointerId: 1, button: 0, clientX: 40, clientY: top + 10 + dy });
  const send = (type: string, dy: number, target: Element = head) => target.dispatchEvent(pointer(type, dy));
  const sendAt = (timeStamp: number, type: string, dy: number) => head.dispatchEvent(Object.defineProperty(pointer(type, dy), 'timeStamp', { value: timeStamp }));
  return { w: wrapper, sheet, top, send, sendAt, topNow: () => Math.round(head.getBoundingClientRect().top) };
}
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('a bottom sheet on a phone, dragged by its head', () => {
  it('follows the finger down and closes when let go past a third of its height', async () => {
    const { w, send, top, topNow } = await openSheet(PHONE);
    send('pointerdown', 0);
    send('pointermove', 180);
    expect(topNow()).toBe(Math.round(top + 180));
    send('pointerup', 180);
    expect(w.emitted('close')).toHaveLength(1);
  });

  it('goes back to its place when let go early, and never above it', async () => {
    const { w, send, top, topNow } = await openSheet(PHONE);
    send('pointerdown', 0);
    send('pointermove', -60);
    expect(topNow()).toBe(Math.round(top));
    send('pointermove', 40);
    await pause(SLOW_MS);
    send('pointermove', 41);
    send('pointerup', 41);
    expect(w.emitted('close')).toBeUndefined();
    await expect.poll(topNow).toBe(Math.round(top));
  });

  it.each([
    { let: 'closes on a quick flick', restMs: 0, closed: [[]] },
    { let: 'stays open when the finger rests before it lets go', restMs: SLOW_MS, closed: undefined },
  ])('$let', async ({ restMs, closed }) => {
    const { w, sendAt } = await openSheet(PHONE);
    sendAt(0, 'pointerdown', 0);
    sendAt(FLICK_MS, 'pointermove', FLICK_PX);
    sendAt(FLICK_MS + restMs, 'pointerup', FLICK_PX);
    expect(w.emitted('close')).toEqual(closed);
  });

  it.each(['busy', 'dirty'])('holds back and stays open while it is %s', async (state) => {
    const { w, send, top, topNow } = await openSheet(PHONE, { [state]: true });
    send('pointerdown', 0);
    send('pointermove', 300);
    expect(topNow()).toBeLessThan(top + 30);
    send('pointerup', 300);
    expect(w.emitted('close')).toBeUndefined();
  });

  it('leaves the close button and the side drawer of a wide screen alone', async () => {
    const phone = await openSheet(PHONE);
    phone.send('pointerdown', 0, phone.w.get('.dialog-close').element);
    phone.send('pointermove', 180);
    expect(phone.topNow()).toBe(Math.round(phone.top));
    phone.w.unmount();
    const wide = await openSheet(DESKTOP);
    wide.send('pointerdown', 0);
    wide.send('pointermove', 180);
    expect(wide.topNow()).toBe(Math.round(wide.top));
  });
});
