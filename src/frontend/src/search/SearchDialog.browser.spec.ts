import { mount } from '@vue/test-utils';
import { beforeEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import '../fonts.css';
import '../styles.css';
import { capitalsCentre, centre, loadLabelFont } from '../testing/alignment.js';
import { axeFindings } from '../testing/axe.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { SEARCH_ROUTES } from './testing/fixtures.js';

const DESKTOP = [1280, 800] as const;
const PHONE = [390, 800] as const;
const PHONE_WIDTHS = [360, 375, 390, 412];
const HALF_A_PIXEL = 0.5;
const AXE_RULES = ['aria-allowed-attr', 'aria-allowed-role', 'aria-required-attr', 'aria-required-children', 'aria-required-parent', 'aria-valid-attr-value', 'aria-dialog-name', 'aria-input-field-name', 'color-contrast', 'label'];

async function open(viewport: readonly [number, number] = DESKTOP): Promise<void> {
  await page.viewport(...viewport);
  mockApi({ ...SEARCH_ROUTES, 'GET /admin/grants': NO_GRANTS, 'GET /notifications/unread-count': { unread: 0 } });
  const { pinia, router } = await setup('/guides');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.poll(() => document.querySelector('.search-dialog')).not.toBeNull();
  await loadLabelFont();
}

const dialog = () => document.querySelector<HTMLDialogElement>('.search-dialog')!;
const row = (id: string) => dialog().querySelector<HTMLElement>(`[data-test="${id}"]`);
const settled = () => Promise.all(dialog().getAnimations().map((animation) => animation.finished));

async function openWithKeys(): Promise<void> {
  await userEvent.keyboard('{Control>}k{/Control}');
  await expect.poll(() => dialog().open).toBe(true);
  await settled();
}

async function search(query: string, expected: string): Promise<void> {
  await userEvent.fill(dialog().querySelector('input')!, query);
  await expect.poll(() => row(expected)).not.toBeNull();
}

beforeEach(() => (document.activeElement as HTMLElement | null)?.blur());

it('opens on Ctrl+K with the cursor in the field, and gives the focus back on Escape', async () => {
  await open();
  const link = document.querySelector<HTMLElement>('.side .nav a')!;
  link.focus();
  await openWithKeys();
  expect(document.activeElement).toBe(dialog().querySelector('input'));
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => dialog().open).toBe(false);
  expect(document.activeElement).toBe(link);
});

it('opens from the sidebar, closes on a click outside, and gives the focus back', async () => {
  await open();
  const entry = document.querySelector<HTMLElement>('.side [data-test="search"]')!;
  await userEvent.click(entry);
  await expect.poll(() => dialog().open).toBe(true);
  await settled();
  await userEvent.click(dialog(), { position: { x: 20, y: -30 } });
  await expect.poll(() => dialog().open).toBe(false);
  expect(document.activeElement).toBe(entry);
});

it('steals no key from the search field of a page', async () => {
  await open();
  await expect.poll(() => document.getElementById('guide-search')).not.toBeNull();
  const field = document.getElementById('guide-search') as HTMLInputElement;
  await userEvent.type(field, 'a/b');
  expect(field.value).toBe('a/b');
  expect(dialog().open).toBe(false);
});

it.each([['a desktop', DESKTOP], ['a phone', PHONE]])('keeps the frame, the field and every column in place as results change on %s', async (_name, viewport) => {
  await open(viewport);
  await openWithKeys();
  const frame = () => [dialog(), dialog().querySelector('.search-head')!, dialog().querySelector('.search-results')!].map((part) => JSON.stringify(part.getBoundingClientRect()));
  const before = frame();
  const measured: { height: number; code: number; name: number; end: number }[] = [];
  for (const [query, id] of [['zz101', 'course-ZZ101'], ['zz102', 'course-ZZ102'], ['yy200', 'course-YY200']] as const) {
    await search(query, id);
    expect(frame()).toEqual(before);
    const line = row(id)!;
    const left = (part: string) => line.querySelector(part)!.getBoundingClientRect().left;
    measured.push({ height: line.getBoundingClientRect().height, code: left('.result-code'), name: left('.result-name'), end: line.querySelector('.result-state')!.getBoundingClientRect().right });
    const name = line.querySelector('.result-name')!;
    expect(name.getBoundingClientRect().height).toBeLessThanOrEqual(line.getBoundingClientRect().height);
  }
  expect(new Set(measured.map((part) => JSON.stringify(part))).size).toBe(1);
  await userEvent.fill(dialog().querySelector('input')!, 'không có gì');
  await expect.poll(() => dialog().querySelector('.search-nothing')?.textContent).toBe('Không tìm thấy.');
  expect(frame()).toEqual(before);
});

it('changes no size when a row is hovered, and makes it the active one', async () => {
  await open();
  await openWithKeys();
  await search('yy20', 'course-YY203');
  const boxes = () => [...dialog().querySelectorAll('.result, .result > *')].map((part) => JSON.stringify(part.getBoundingClientRect()));
  const before = boxes();
  await userEvent.hover(row('course-YY202')!);
  await userEvent.hover(row('course-YY203')!);
  await expect.poll(() => row('course-YY203')!.getAttribute('aria-selected')).toBe('true');
  expect(boxes()).toEqual(before);
});

it('keeps the active row in view while the arrows move, and shows the first label again at the top', async () => {
  await open();
  await openWithKeys();
  const view = () => dialog().querySelector('.search-results')!.getBoundingClientRect();
  await userEvent.keyboard('{ArrowUp}');
  const last = () => dialog().querySelector('.result.active')!.getBoundingClientRect();
  await expect.poll(() => last().bottom).toBeLessThanOrEqual(view().bottom + HALF_A_PIXEL);
  await userEvent.keyboard('{ArrowDown}');
  await expect.poll(() => dialog().querySelector('.search-group-label')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(view().top - HALF_A_PIXEL);
});

it('centres each icon on the capitals of its label, in the results and in the sidebar entry', async () => {
  await open();
  const offCentre = (pair: Element, label: string) => Math.abs(centre(pair.querySelector('svg')!) - capitalsCentre(pair.querySelector<HTMLElement>(label)!));
  const entry = document.querySelector('.side [data-test="search"]')!;
  expect(offCentre(entry, '.tx')).toBeLessThanOrEqual(HALF_A_PIXEL);
  expect(offCentre(entry, '.key-hint')).toBeLessThanOrEqual(HALF_A_PIXEL);
  await openWithKeys();
  for (const pair of dialog().querySelectorAll('.icon-label')) expect(offCentre(pair, '.result-name'), pair.textContent!).toBeLessThanOrEqual(HALF_A_PIXEL);
  await search('thu', 'guide-zz-reset');
  for (const pair of dialog().querySelectorAll('.icon-label')) expect(offCentre(pair, '.result-name'), pair.textContent!).toBeLessThanOrEqual(HALF_A_PIXEL);
  await search('zz101', 'course-ZZ101');
  expect(offCentre(row('course-ZZ101')!.querySelector('.chip')!, 'span')).toBeLessThanOrEqual(HALF_A_PIXEL);
});

it.each(PHONE_WIDTHS)('opens from the phone bar at %i px, which keeps one row and every icon', async (width) => {
  await open([width, PHONE[1]]);
  const bar = document.querySelector('.mobile-top')!;
  expect(bar.querySelector('.end')!.getBoundingClientRect().top).toBeLessThan(bar.querySelector('.brand')!.getBoundingClientRect().bottom);
  expect(bar.querySelector('.lang-btn svg')!.getBoundingClientRect().width).toBeGreaterThan(0);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  await userEvent.click(bar.querySelector('[data-test="search-phone"]')!);
  await expect.poll(() => dialog().open).toBe(true);
  await settled();
  const box = dialog().getBoundingClientRect();
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(width);
});

it('has a combobox and a list that a screen reader can follow', async () => {
  await open();
  await openWithKeys();
  await search('zz', 'course-ZZ101');
  expect(await axeFindings(AXE_RULES)).toEqual([]);
});
