import { mount, type VueWrapper } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 780;
const SUBPIXEL_TOLERANCE = 0.5;
const ONE_LINE_BAR_HEIGHT = 66;
const ROOMY_PHONE_WIDTH = 600;
const SPARE_PX = 1;
const LARGE_TEXT = '24px';
const CLEAR_OF_THE_EDGE_PX = 3;
const SCROLLED_Y = 200;
const SCROLL_TOLERANCE_PX = 1;
const BACKDROP_OFFSET_PX = 20;
const ROUTES = {
  'GET /admin/grants': NO_GRANTS,
  'GET /users/me/audit': degreeAudit(),
  'GET /plans': { plans: [] },
  'GET /notifications': { notifications: [], nextBefore: null },
  'GET /notifications/unread-count': { unread: 0 },
  'GET /academic-calendar': { events: [] },
  'GET /users/me/onboarding': NOT_STARTED,
};

function textBox(element: Element): DOMRect {
  const range = document.createRange();
  range.selectNodeContents(element);
  return range.getBoundingClientRect();
}

let wrapper: VueWrapper | undefined;

async function mountDashboard(): Promise<VueWrapper> {
  mockApi(ROUTES);
  const { pinia, router } = await setup('/dashboard');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await document.fonts.ready;
  return wrapper;
}

async function resize(width: number): Promise<void> {
  await page.viewport(width, PHONE_HEIGHT);
  await expect.poll(() => window.innerWidth).toBe(width);
}

function topBarRows(bar: Element) {
  const brand = bar.querySelector('.brand')!.getBoundingClientRect();
  const end = bar.querySelector('.end')!.getBoundingClientRect();
  const name = textBox(bar.querySelector('.brand .name')!);
  return { oneRow: end.top < brand.bottom, nameClearOfButtons: end.top >= name.bottom || name.right <= end.left + SUBPIXEL_TOLERANCE };
}

it.each(['vi', 'en'] as const)('aligns the phone tab icons and labels in %s', async (lang) => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  const view = await mountDashboard();

  const bar = view.get('.tabbar').element.getBoundingClientRect();
  const tabs = view.findAll('.tabbar > :is(a, button)').map((tab) => {
    const icon = tab.get('svg').element.getBoundingClientRect();
    const label = tab.get('span').element;
    const range = document.createRange();
    range.selectNodeContents(label);
    const box = tab.element.getBoundingClientRect();
    const text = textBox(label);
    return {
      text: label.textContent ?? '',
      iconTop: icon.top,
      gap: label.getBoundingClientRect().top - icon.bottom,
      lines: range.getClientRects().length,
      inside: text.left - box.left >= CLEAR_OF_THE_EDGE_PX && box.right - text.right >= CLEAR_OF_THE_EDGE_PX,
    };
  });
  const [first] = tabs;
  expect(bar.height).toBeLessThanOrEqual(ONE_LINE_BAR_HEIGHT);
  for (const tab of tabs) {
    expect.soft(tab.lines, `${tab.text} stays on one line`).toBe(1);
    expect.soft(tab.inside, `${tab.text} inside its tab, clear of its edges`).toBe(true);
  }
  const reserve = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom);
  expect(reserve).toBeGreaterThanOrEqual(window.innerHeight - bar.top);
  for (const tab of tabs) {
    expect.soft(Math.abs(tab.iconTop - first!.iconTop), tab.text).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE);
    expect.soft(Math.abs(tab.gap - first!.gap), tab.text).toBeLessThanOrEqual(SUBPIXEL_TOLERANCE);
  }
});

it('keeps every tab inside the bar at a large text size, naming at least the current one', async () => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  const view = await mountDashboard();
  document.documentElement.style.fontSize = LARGE_TEXT;
  const bar = view.get('.tabbar').element;
  const edge = bar.getBoundingClientRect().right;
  for (const tab of view.findAll('.tabbar > :is(a, button)')) {
    expect.soft(tab.get('span').element.getBoundingClientRect().right, tab.text()).toBeLessThanOrEqual(edge);
    expect.soft(tab.text()).not.toBe('');
  }
  expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth);
  expect(view.get(".tabbar [aria-current='page'] span").element.getBoundingClientRect().width).toBeGreaterThan(SPARE_PX);
  document.documentElement.style.removeProperty('font-size');
});

it('keeps the phone top bar on one row while the brand fits beside its buttons', async () => {
  await resize(ROOMY_PHONE_WIDTH);
  const bar = (await mountDashboard()).get('.mobile-top').element;
  const style = getComputedStyle(bar);
  const outside = window.innerWidth - bar.clientWidth + Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
  const content = bar.querySelector('.brand')!.getBoundingClientRect().width + bar.querySelector('.end')!.getBoundingClientRect().width;

  await resize(Math.ceil(content + outside) + SPARE_PX);
  expect(topBarRows(bar), 'with room to spare').toEqual({ oneRow: true, nameClearOfButtons: true });
  await resize(Math.floor(content + outside) - SPARE_PX);
  expect(topBarRows(bar), 'without room').toEqual({ oneRow: false, nameClearOfButtons: true });
});

it('restores focus to More without scrolling when closed after pointer or keyboard open', async () => {
  await resize(PHONE_WIDTH);
  const view = await mountDashboard();
  const spacer = document.createElement('div');
  spacer.style.height = `${PHONE_HEIGHT * 2}px`;
  document.body.append(spacer);
  try {
    window.scrollTo(0, SCROLLED_Y);
    const scrollBefore = window.scrollY;
    expect(scrollBefore).toBeGreaterThan(0);

    const more = view.get<HTMLButtonElement>('[data-test="more"]').element;
    const sheet = view.get<HTMLDialogElement>('dialog#more-sheet').element;

    await userEvent.click(more);
    await expect.poll(() => sheet.open).toBe(true);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(sheet.contains(document.activeElement)).toBe(true);
    expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

    await userEvent.keyboard('{Escape}');
    await expect.poll(() => sheet.open).toBe(false);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(more);
    expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

    await userEvent.click(more);
    await expect.poll(() => sheet.open).toBe(true);
    await userEvent.click(sheet.querySelector<HTMLButtonElement>('button[aria-label="Đóng"]')!);
    await expect.poll(() => sheet.open).toBe(false);
    expect(document.activeElement).toBe(more);
    expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

    await userEvent.click(more);
    await expect.poll(() => sheet.open).toBe(true);
    await Promise.all(sheet.getAnimations().map((slide) => slide.finished));
    await userEvent.click(sheet, { position: { x: BACKDROP_OFFSET_PX, y: -BACKDROP_OFFSET_PX } });
    await expect.poll(() => sheet.open).toBe(false);
    expect(document.activeElement).toBe(more);
    expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

    more.focus({ preventScroll: true });
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => sheet.open).toBe(true);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => sheet.open).toBe(false);
    expect(document.activeElement).toBe(more);
    expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);
  } finally {
    spacer.remove();
    window.scrollTo(0, 0);
  }
});
