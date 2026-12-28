import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import App from '../App.vue';
import '../styles.css';
import '../fonts.css';
import { capitalsCentre, centre, loadLabelFont } from '../testing/alignment.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const DESKTOP = 1280;
const HEIGHT = 800;
const SHORT_HEIGHT = 480;
const PIXEL_TOLERANCE = 0.5;
const ROW_HEIGHT = 36;
const NARROW_WIDTH = 72;
const GAP_AT_THE_RIGHT = 17;

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
});

async function open(height: number): Promise<HTMLElement> {
  await page.viewport(DESKTOP, height);
  mockApi({ 'GET /guides': { guides: [] }, 'GET /admin/grants': { userId: 'zz', programs: [], permissions: [] }, 'GET /notifications/unread-count': { unread: 2 } });
  const { pinia, router } = await setup('/guides');
  wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body });
  return document.querySelector<HTMLElement>('.side')!;
}

const boxes = (side: HTMLElement) => [...side.querySelectorAll('.nav .icon, .side-foot .icon, .avatar')].map((el) => el.getBoundingClientRect());

it('collapses without moving an icon sideways or the collapse control’s row, and stacks back and forward under it', async () => {
  const side = await open(HEIGHT);
  const toggle = side.querySelector<HTMLElement>('.collapse-toggle')!;
  const [icons, toggleTop] = [boxes(side), toggle.getBoundingClientRect().top];
  expect(side.getBoundingClientRect().right - toggle.getBoundingClientRect().right).toBeCloseTo(GAP_AT_THE_RIGHT, 0);
  toggle.click();
  await expect.poll(() => side.getBoundingClientRect().width).toBe(NARROW_WIDTH);
  const [back, forward] = [...side.querySelectorAll('.side-history button')].map((button) => button.getBoundingClientRect());
  expect(back!.top).toBeGreaterThanOrEqual(toggle.getBoundingClientRect().bottom - PIXEL_TOLERANCE);
  expect(forward!.top).toBeGreaterThanOrEqual(back!.bottom);
  const navShift = boxes(side)[0]!.top - icons[0]!.top;
  const navIcons = side.querySelectorAll('.nav .icon').length;
  boxes(side).forEach((box, i) => {
    expect(Math.abs(box.left - icons[i]!.left)).toBeLessThan(PIXEL_TOLERANCE);
    expect(Math.abs(box.top - icons[i]!.top - (i < navIcons ? navShift : 0))).toBeLessThan(PIXEL_TOLERANCE);
  });
  expect(toggle.getBoundingClientRect().top).toBe(toggleTop);
  expect(side.getBoundingClientRect().right - toggle.getBoundingClientRect().right).toBeCloseTo(GAP_AT_THE_RIGHT, 0);
});

it('fits the brand, back, forward and the collapse control on one row without overlap', async () => {
  const side = await open(HEIGHT);
  await document.fonts.ready;
  const [brand, history, toggle] = ['.side-top .brand', '.side-history', '.collapse-toggle'].map((selector) => side.querySelector(selector)!.getBoundingClientRect());
  expect(brand!.right).toBeLessThanOrEqual(history!.left + PIXEL_TOLERANCE);
  expect(history!.right).toBeLessThanOrEqual(toggle!.left + PIXEL_TOLERANCE);
});

it('keeps the brand row and the profile in view in a short window', async () => {
  const side = await open(SHORT_HEIGHT);
  for (const selector of ['.collapse-toggle', '.me']) {
    const { top, bottom } = side.querySelector(selector)!.getBoundingClientRect();
    expect(top, selector).toBeGreaterThanOrEqual(0);
    expect(bottom, selector).toBeLessThanOrEqual(SHORT_HEIGHT);
  }
});

it('sits every label on the middle of its icon, in rows of one height', async () => {
  const side = await open(HEIGHT);
  await loadLabelFont();
  for (const row of side.querySelectorAll<HTMLElement>('.nav a, .side-toggle')) {
    expect(Math.abs(centre(row.querySelector('.icon')!) - capitalsCentre(row.querySelector<HTMLElement>('.tx')!)), row.textContent!).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect(row.getBoundingClientRect().height).toBe(ROW_HEIGHT);
  }
});
