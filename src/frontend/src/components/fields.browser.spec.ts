import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { defineComponent, h, ref, type Component } from 'vue';
import '../styles.css';
import CourseTile from './CourseTile.vue';
import DateField from './DateField.vue';
import FileDrop from './FileDrop.vue';
import LoadSwap from './LoadSwap.vue';
import ModalDialog from './ModalDialog.vue';
import PasswordField from './PasswordField.vue';

const PHONE = { width: 360, height: 700 };
const LONG_NAME = 'Nhập môn phương pháp nghiên cứu khoa học và kỹ năng viết báo cáo kỹ thuật nâng cao';
const NAME_LINES = 2;
const ROUNDING_PX = 1;

let host: HTMLDivElement;
const closes = ref(0);

function show(component: Component, props: Record<string, unknown>, start: unknown, inDialog = false) {
  const value = ref(start);
  const field = () => h(component, { ...props, modelValue: value.value, 'onUpdate:modelValue': (next: unknown) => (value.value = next) });
  const App = defineComponent(() => () => (inDialog ? h(ModalDialog, { open: true, labelledby: 'zz', title: 'zz', onClose: () => closes.value++ }, field) : field()));
  mount(App, { attachTo: host, global: { plugins: [createPinia()] } });
  return value;
}

beforeEach(async () => {
  closes.value = 0;
  await page.viewport(PHONE.width, PHONE.height);
  host = document.body.appendChild(document.createElement('div'));
});
afterEach(() => host.remove());

describe('PasswordField', () => {
  it('keeps the focus and the caret in the input when the password is shown', async () => {
    show(PasswordField, { label: 'Mật khẩu', autocomplete: 'current-password' }, 'zz-secret');
    const input = document.querySelector('input')!;
    input.focus();
    input.setSelectionRange(3, 3);
    await page.getByRole('button', { name: 'Hiện mật khẩu' }).click();
    await expect.poll(() => input.type).toBe('text');
    expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(3);
  });
});

describe('DateField', () => {
  const focusedDay = () => (document.activeElement as HTMLElement).dataset.day;

  it('moves by day, week and month on the keyboard, and picks with Enter', async () => {
    const value = show(DateField, { 'aria-label': 'Ngày bắt đầu' }, '2026-09-07');
    document.querySelector('input')!.focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect.poll(focusedDay).toBe('2026-09-07');
    for (const [key, day] of [
      ['{ArrowRight}', '2026-09-08'],
      ['{ArrowDown}', '2026-09-15'],
      ['{End}', '2026-09-20'],
      ['{Home}', '2026-09-14'],
      ['{PageDown}', '2026-10-14'],
      ['{ArrowUp}', '2026-10-07'],
    ] as const) {
      await userEvent.keyboard(key);
      await expect.poll(focusedDay).toBe(day);
    }
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => value.value).toBe('2026-10-07');
    expect(document.querySelector('input')!.value).toBe('07/10/2026');
    await expect.poll(() => document.querySelector('.date-pop')).toBeNull();
  });

  it('closes only itself on Escape inside a dialog', async () => {
    show(DateField, { 'aria-label': 'Ngày bắt đầu' }, '2026-09-07', true);
    await page.getByRole('button', { name: 'Mở lịch' }).click();
    await expect.poll(focusedDay).toBe('2026-09-07');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => document.querySelector('.date-pop')).toBeNull();
    expect(closes.value).toBe(0);
    expect(document.querySelector('dialog')!.open).toBe(true);
    expect(document.activeElement?.className).toBe('date-open');
  });

  it('stays inside a phone screen', async () => {
    show(DateField, { 'aria-label': 'Ngày bắt đầu' }, '2026-09-07');
    await page.getByRole('button', { name: 'Mở lịch' }).click();
    await expect.poll(focusedDay).toBe('2026-09-07');
    const pop = document.querySelector('.date-pop')!;
    await Promise.allSettled(pop.getAnimations().map((animation) => animation.finished));
    const { left, right, bottom } = pop.getBoundingClientRect();
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(PHONE.width);
    expect(bottom).toBeLessThanOrEqual(PHONE.height);
    expect(pop.scrollWidth).toBe(pop.clientWidth);
  });
});

describe('FileDrop', () => {
  it('takes a file from the native input that covers it, and its remove button stays reachable', async () => {
    const value = show(FileDrop, { label: 'Chọn tệp CSV', accept: '.csv' }, null);
    await userEvent.upload(page.getByLabelText('Chọn tệp CSV'), new File(['zz,1'], 'zz.csv', { type: 'text/csv' }));
    await expect.poll(() => (value.value as File | null)?.name).toBe('zz.csv');
    await page.getByRole('button', { name: 'Bỏ tệp zz.csv' }).click();
    await expect.poll(() => value.value).toBeNull();
  });
});

describe('CourseTile', () => {
  it('holds a long Vietnamese name in two lines on a phone, with nothing cut off sideways', () => {
    host.style.width = '170px';
    mount(CourseTile, { attachTo: host, props: { code: 'BAA00101', name: LONG_NAME, credits: 4, group: 'gen', as: 'button' }, global: { plugins: [createPinia()] } });
    const tile = document.querySelector<HTMLElement>('.course-tile')!;
    const name = tile.querySelector<HTMLElement>('.course-name')!;
    expect(name.offsetHeight).toBeLessThanOrEqual(Number.parseFloat(getComputedStyle(name).lineHeight) * NAME_LINES + ROUNDING_PX);
    expect(name.scrollHeight).toBeGreaterThan(name.clientHeight);
    expect(tile.scrollWidth).toBe(tile.clientWidth);
    expect(tile.querySelector<HTMLElement>('.course-code')!.scrollWidth).toBeLessThanOrEqual(tile.querySelector<HTMLElement>('.course-code')!.offsetWidth);
  });
});

describe('LoadSwap', () => {
  it('holds the space of the skeleton from the first frame and puts the content in the same place', async () => {
    const block = () => h('div', { class: 'zz-block', style: 'height: 120px' });
    const w = mount(LoadSwap, { attachTo: host, props: { status: 'loading', failedText: 'zz' }, slots: { default: block, skeleton: block }, global: { plugins: [createPinia()], stubs: { transition: false } } });
    const height = () => w.element.getBoundingClientRect().height;
    expect(height()).toBe(120);
    await expect.poll(() => w.find('.waiting').exists()).toBe(false);
    await w.setProps({ status: 'loaded' });
    await expect.poll(() => w.find('[data-test="skeleton"]').exists()).toBe(false);
    expect(height()).toBe(120);
  });
});
