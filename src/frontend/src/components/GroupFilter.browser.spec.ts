import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../fonts.css';
import '../styles.css';
import GroupFilter, { type FilterGroup } from './GroupFilter.vue';

const DESKTOP = 1280;
const PHONE = 390;
const HEIGHT = 900;
const TRAY_WIDTH_PX = 296;
const GROUPS: FilterGroup[] = [
  { id: 'a', name: 'Khoa học máy tính (A) - Kiến thức bắt buộc', colour: 'core', earned: 20, needed: 40 },
  { id: 'b', name: 'Khoa học máy tính (C) - Kiến thức tự chọn', colour: 'elec', earned: 0, needed: 43, sharedWith: 'chung với (B)' },
  { id: 'c', name: 'Kiến thức tốt nghiệp', colour: 'thesis', earned: 0, needed: 10 },
];

let host: HTMLDivElement;
beforeEach(() => {
  setActivePinia(createPinia());
  host = document.createElement('div');
  document.body.append(host);
});
afterEach(() => host.remove());

function show(narrow: boolean, modelValue: string | null = null) {
  host.style.width = narrow ? `${TRAY_WIDTH_PX}px` : 'auto';
  return mount(GroupFilter, { attachTo: host, props: { modelValue, groups: GROUPS, label: 'Lọc theo nhóm', total: { earned: 50, needed: 163 }, narrow } });
}
const rightEdges = (selector: string) => new Set([...document.querySelectorAll(selector)].map((el) => Math.round(el.getBoundingClientRect().right)));

it.each([
  [DESKTOP, false, 40],
  [PHONE, true, 60],
])('keeps one height whatever is chosen (%i px)', async (width, narrow, height) => {
  await page.viewport(width, HEIGHT);
  const w = show(narrow);
  for (const chosen of [null, 'a', 'b', 'c']) {
    await w.setProps({ modelValue: chosen });
    expect(w.get('button').element.getBoundingClientRect().height, String(chosen)).toBe(height);
  }
});

it.each([
  [DESKTOP, false],
  [PHONE, true],
])('shows whole names and puts every amount on one right edge, inside the window (%i px)', async (width, narrow) => {
  await page.viewport(width, HEIGHT);
  show(narrow, 'b');
  await userEvent.click(page.getByRole('combobox'));
  const list = document.querySelector<HTMLElement>('.ui-select-list')!;
  await expect.poll(() => getComputedStyle(list).opacity).toBe('1');
  for (const name of list.querySelectorAll<HTMLElement>('.filter-label')) expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  expect(rightEdges('.filter-row > .filter-amount').size).toBe(1);
  expect(list.scrollWidth).toBe(list.clientWidth);
  const box = list.getBoundingClientRect();
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(width);
  if (narrow) expect(box.width).toBeCloseTo(TRAY_WIDTH_PX, 0);
});
