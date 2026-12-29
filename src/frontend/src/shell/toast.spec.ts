import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import ToastHost from './ToastHost.vue';
import { TOAST_MS, useToast } from './toast.js';

describe('useToast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows a message immediately and clears it after TOAST_MS', () => {
    const toast = useToast();
    expect(toast.message).toBe('');

    toast.show('Đã lưu lộ trình.');
    expect(toast.message).toBe('Đã lưu lộ trình.');

    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(toast.message).toBe('Đã lưu lộ trình.');

    vi.advanceTimersByTime(1);
    expect(toast.message).toBe('');
  });

  it('restarts the timer when a newer message replaces an earlier one', () => {
    const toast = useToast();
    toast.show('Đang lưu…');
    vi.advanceTimersByTime(TOAST_MS - 500);

    toast.show('Đã lưu.');
    vi.advanceTimersByTime(500);
    expect(toast.message).toBe('Đã lưu.');

    vi.advanceTimersByTime(TOAST_MS - 500);
    expect(toast.message).toBe('');
  });

  it('renders a polite status banner in ToastHost only while a message is active', async () => {
    const w = mount(ToastHost);
    const banner = w.get('[data-test="toast"]');
    expect(banner.attributes('role')).toBe('status');
    expect(banner.attributes('aria-live')).toBe('polite');
    expect(w.find('.toast').exists()).toBe(false);

    useToast().show('Đã hoàn tác.');
    await nextTick();
    expect(banner.text()).toBe('Đã hoàn tác.');
    expect(w.find('.toast').exists()).toBe(true);

    vi.advanceTimersByTime(TOAST_MS);
    await nextTick();
    expect(banner.text()).toBe('');
    expect(w.find('.toast').exists()).toBe(false);
    w.unmount();
  });

  it('offers an action that runs once and closes the toast', async () => {
    const w = mount(ToastHost);
    const run = vi.fn();
    useToast().show('Không lưu được.', { label: 'Thử lại', run });
    await nextTick();
    const button = w.get('[data-test="toast-action"]');
    expect(button.text()).toBe('Thử lại');
    expect(w.get<HTMLElement>('[data-test="toast-time"]').element.style.animationDuration).toBe(`${TOAST_MS}ms`);
    await button.trigger('click');
    expect(run).toHaveBeenCalledOnce();
    expect(w.find('.toast').exists()).toBe(false);

    useToast().show('Đã lưu.');
    await nextTick();
    expect(w.find('[data-test="toast-action"]').exists()).toBe(false);
    expect(w.find('[data-test="toast-time"]').exists()).toBe(false);
    w.unmount();
  });

  it('keeps the action of a toast that its own action shows', () => {
    const toast = useToast();
    const again = { label: 'Thử lại', run: vi.fn() };
    toast.show('Không lưu được.', { label: 'Thử lại', run: () => toast.show('Vẫn không lưu được.', again) });
    toast.act();
    expect([toast.message, toast.action]).toEqual(['Vẫn không lưu được.', again]);
  });

  it('starts the time line again when the same message is shown again', async () => {
    const w = mount(ToastHost);
    const line = () => w.get('[data-test="toast-time"]').element;
    useToast().show('Không lưu được.', { label: 'Thử lại', run: vi.fn() });
    await nextTick();
    const first = line();
    useToast().show('Không lưu được.', { label: 'Thử lại', run: vi.fn() });
    await nextTick();
    expect(line()).not.toBe(first);
  });

  it('stays while the pointer or the focus is on it', async () => {
    const w = mount(ToastHost);
    const toast = useToast();
    toast.show('Không lưu được.', { label: 'Thử lại', run: vi.fn() });
    await nextTick();
    await w.get('.toast').trigger('pointerenter');
    vi.advanceTimersByTime(TOAST_MS * 2);
    expect(toast.message).toBe('Không lưu được.');
    await w.get('.toast').trigger('pointerleave');
    vi.advanceTimersByTime(TOAST_MS);
    expect(toast.message).toBe('');
    w.unmount();
  });
});
