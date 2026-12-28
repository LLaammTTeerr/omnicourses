import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { defineComponent, h, nextTick, reactive } from 'vue';
import ModalDialog from './ModalDialog.vue';

const NO_EVENT_WAIT_MS = 100;
const ESCAPES_WHILE_BUSY = 3;
const MAX_ESCAPES_UNTIL_CLOSED = 6;

const state = reactive({ open: true, busy: false, accept: true as boolean | 'native', closes: 0 });
const Parent = defineComponent({
  setup() {
    const close = () => {
      state.closes++;
      if (state.accept === true || (state.accept === 'native' && !document.querySelector('dialog')?.open)) state.open = false;
    };
    return () =>
      h(ModalDialog, { open: state.open, busy: state.busy, busyText: 'Đang xử lý…', labelledby: 'modal-title', onClose: close }, () => [
        h('h2', { id: 'modal-title' }, 'Xóa thử?'),
        h('button', { type: 'button', onClick: () => (state.busy = true) }, 'Xóa'),
      ]);
  },
});

describe('ModalDialog in a real browser', () => {
  let host: HTMLDivElement;
  let events: string[];
  let showModal: ReturnType<typeof vi.spyOn>;

  async function render(errorHandler?: (e: unknown) => void): Promise<HTMLDialogElement> {
    mount(Parent, { attachTo: host, global: { plugins: [createPinia()], config: errorHandler === undefined ? {} : { errorHandler } } });
    await expect.element(page.getByRole('dialog', { name: 'Xóa thử?' })).toBeVisible();
    const el = host.querySelector('dialog')!;
    el.addEventListener('cancel', (e) => events.push(`cancel:${e.cancelable}`));
    el.addEventListener('close', () => events.push('close'));
    return el;
  }
  const waitToSeeThatNoEventFollows = () => new Promise((resolve) => setTimeout(resolve, NO_EVENT_WAIT_MS));
  async function pressEscapeAndWaitForTheBrowser(): Promise<void> {
    const seen = events.length;
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => events.length > seen && events.at(-1) !== 'cancel:false').toBe(true);
  }

  beforeEach(() => {
    Object.assign(state, { open: true, busy: false, accept: true, closes: 0 });
    events = [];
    showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(() => {
    host.remove();
  });

  it('keeps its height and its buttons in place when the working text appears', async () => {
    const el = await render();
    const button = page.getByRole('button', { name: 'Xóa' });
    const place = () => [el.getBoundingClientRect().height, button.element().getBoundingClientRect().top];
    await Promise.all(el.getAnimations().map((animation) => animation.finished));
    const idle = place();
    await button.click();
    await expect.element(page.getByText('Đang xử lý…')).toBeVisible();
    expect(place()).toEqual(idle);
  });

  it('refuses Escape while busy, without closing, telling the parent or reopening, and says it is working', async () => {
    const el = await render();
    await page.getByRole('button', { name: 'Xóa' }).click();

    for (let i = 0; i < ESCAPES_WHILE_BUSY; i++) await userEvent.keyboard('{Escape}');
    await waitToSeeThatNoEventFollows();

    expect(state.closes).toBe(0);
    expect(events).toEqual([]);
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(el.open).toBe(true);
    expect(el.matches(':modal')).toBe(true);
    await expect.element(page.getByRole('status')).toHaveTextContent('Đang xử lý…');
  });

  it('emits close once for an Escape the page cannot prevent, and stays closed when the parent accepts it', async () => {
    state.accept = 'native';
    const el = await render();
    for (let i = 0; i < MAX_ESCAPES_UNTIL_CLOSED && !events.includes('close'); i++) await pressEscapeAndWaitForTheBrowser();

    const prevented = events.filter((e) => e === 'cancel:true').length;
    expect(events).toEqual([...Array<string>(prevented).fill('cancel:true'), 'cancel:false', 'close']);
    expect(state.closes).toBe(prevented + 1);
    expect(state.open).toBe(false);
    expect(el.open).toBe(false);
    expect(showModal).toHaveBeenCalledTimes(1);
  });

  it('shows itself again, without telling the parent, when the browser closes it while busy', async () => {
    const el = await render();
    state.busy = true;
    await nextTick();
    el.close();

    await expect.poll(() => events).toEqual(['close']);
    expect(el.open).toBe(true);
    expect(el.matches(':modal')).toBe(true);
    await waitToSeeThatNoEventFollows();
    expect(state.closes).toBe(0);
  });

  it('ignores a close event queued before the parent opened it again', async () => {
    const el = await render();
    state.open = false;
    await nextTick();
    state.open = true;
    await nextTick();

    await expect.poll(() => events).toEqual(['close']);
    expect(state.closes).toBe(0);
    expect(el.open).toBe(true);
  });

  it('reports a dialog it cannot show again, and lets the parent close it', async () => {
    const errors: unknown[] = [];
    const el = await render((e) => errors.push(e));
    state.busy = true;
    await nextTick();
    const failure = new DOMException('detached', 'InvalidStateError');
    showModal.mockImplementation(() => {
      throw failure;
    });
    el.close();

    await expect.poll(() => errors).toEqual([failure]);
    expect(state.closes).toBe(1);
    expect(state.open).toBe(false);
  });
});
