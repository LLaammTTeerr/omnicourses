import { setImmediate } from 'node:timers/promises';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import TooltipHost from './TooltipHost.vue';

let wrapper: VueWrapper | undefined;
let button: HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers();
  button = document.createElement('button');
  button.title = 'Hoàn tác (Ctrl+Z)';
  button.textContent = 'Undo';
  document.body.append(button);
  wrapper = mount(TooltipHost, { attachTo: document.body });
});
afterEach(() => {
  button.remove();
  vi.useRealTimers();
});

const tip = () => document.querySelector<HTMLElement>('[role="tooltip"]');

describe('TooltipHost', () => {
  it('shows a title in its own tooltip after a short hover, instead of the browser one', async () => {
    button.dispatchEvent(new Event('pointerover', { bubbles: true }));
    expect(button.hasAttribute('title')).toBe(false);
    expect(tip()?.hidden).toBe(true);
    vi.advanceTimersByTime(400);
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(false);
    expect(tip()?.textContent).toBe('Hoàn tác (Ctrl+Z)');
    expect(button.getAttribute('aria-describedby')).toBe(tip()!.id);
  });

  it('hides it and gives the title back when the pointer leaves', async () => {
    button.dispatchEvent(new Event('pointerover', { bubbles: true }));
    vi.advanceTimersByTime(400);
    await wrapper!.vm.$nextTick();
    button.dispatchEvent(new Event('pointerout', { bubbles: true }));
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(true);
    expect(button.getAttribute('title')).toBe('Hoàn tác (Ctrl+Z)');
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });

  it('shows at once on keyboard focus and hides on Escape', async () => {
    button.focus();
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(true);
  });

  it.each([
    {
      dismissal: 'the focused control goes away',
      dismiss: () => button.dispatchEvent(new FocusEvent('focusout', { bubbles: true })),
    },
    {
      dismissal: 'a pointer press dismisses the tooltip',
      dismiss: () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })),
    },
  ])('stays hidden when $dismissal before placement', async ({ dismiss }) => {
    const rejections: unknown[] = [];
    const recordRejection = (reason: unknown) => rejections.push(reason);
    process.on('unhandledRejection', recordRejection);
    onTestFinished(() => { process.off('unhandledRejection', recordRejection); });

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    button.focus();
    expect(button.getAttribute('aria-describedby')).toBe(tip()!.id);
    dismiss();
    await setImmediate();

    expect(rejections).toEqual([]);
    expect(tip()?.hidden).toBe(true);
    expect(button.getAttribute('title')).toBe('Hoàn tác (Ctrl+Z)');
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });

  it('stays out of the way while something is dragged', async () => {
    document.body.classList.add('dragging');
    button.dispatchEvent(new Event('pointerover', { bubbles: true }));
    vi.advanceTimersByTime(400);
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(true);
    expect(button.getAttribute('title')).toBe('Hoàn tác (Ctrl+Z)');
    document.body.classList.remove('dragging');
  });

  it('leaves native titles alone inside an open dialog so tooltips do not render behind the modal backdrop', async () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    const modalBtn = document.createElement('button');
    modalBtn.title = 'Đóng hộp thoại';
    dialog.append(modalBtn);
    document.body.append(dialog);

    try {
      modalBtn.dispatchEvent(new Event('pointerover', { bubbles: true }));
      vi.advanceTimersByTime(400);
      modalBtn.focus();
      await wrapper!.vm.$nextTick();
      expect(modalBtn.getAttribute('title')).toBe('Đóng hộp thoại');
      expect(modalBtn.hasAttribute('aria-describedby')).toBe(false);
      expect(tip()?.hidden).toBe(true);
    } finally {
      dialog.remove();
    }
  });

  it.each([
    { when: 'before its tooltip shows', wait: 0 },
    { when: 'while its tooltip shows', wait: 400 },
  ])('leaves no tooltip behind when the control is removed $when', async ({ wait }) => {
    button.dispatchEvent(new Event('pointerover', { bubbles: true }));
    vi.advanceTimersByTime(wait);
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(wait === 0);
    button.remove();
    await setImmediate();
    vi.advanceTimersByTime(400);
    await wrapper!.vm.$nextTick();
    expect(tip()?.hidden).toBe(true);
  });
});
