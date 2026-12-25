import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import CalendarView from './CalendarView.vue';
import { calendar, event, REGISTRATION } from './testing/fixtures.js';

const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const BUSY_DAY = '2026-11-18';
const EVENTS_ON_BUSY_DAY = 5;
const EVENTS = Array.from({ length: EVENTS_ON_BUSY_DAY }, (_unused, i) => event({ id: `zz-${i}`, kind: 'other', startsOn: BUSY_DAY, title: `Sự kiện thử ${i + 1}` }));
const THIRD_DAY_OF_REGISTRATION = '2026-11-12';
const NEXT_MONDAY = '2026-11-16';
const PHONE = { width: 390, height: 640 };
const WIDE = { width: 1600, height: 900 };
const focusedDay = () => document.activeElement?.closest('[data-day]')?.getAttribute('data-day') ?? focused();

describe('CalendarView in a real browser: where focus goes when the pressed control goes away (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_12_NOV_10AM_IN_VIETNAM);
  });
  afterEach(() => {
    wrapper?.unmount();
    vi.useRealTimers();
  });

  async function render(events = EVENTS): Promise<VueWrapper> {
    mockApi({ 'GET /academic-calendar': calendar(events) });
    const app = await setup('/calendar');
    wrapper = mount(CalendarView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('[data-test="week"]').exists()).toBe(true);
    return wrapper;
  }

  async function inMonth(w: VueWrapper): Promise<void> {
    await pressEnterOn(w.get('[data-test="tab-month"]').element);
    await expect.poll(() => w.find('[data-test="month"]').exists()).toBe(true);
  }

  it.each([
    { control: 'a day number', selector: `[data-day="${BUSY_DAY}"] .n` },
    { control: 'the more link of a full day', selector: `[data-day="${BUSY_DAY}"] .more` },
  ])('moves focus from $control of the month to the week picker once the week opens', async ({ selector }) => {
    const w = await render();
    await inMonth(w);
    await pressEnterOn(w.get(selector).element);
    await expect.poll(() => w.find('[data-test="week"]').exists()).toBe(true);
    await expect.poll(focused).toBe('range');
  });

  const detailsBox = (w: VueWrapper) => w.get('[data-test="detail"]').element.getBoundingClientRect();

  it.each(['week', 'month'])('brings the details of a date pressed in the %s into view on a phone, and focus with them', async (mode) => {
    await page.viewport(PHONE.width, PHONE.height);
    const w = await render([REGISTRATION]);
    if (mode === 'month') await inMonth(w);
    const chip = w.get(`[data-day="${THIRD_DAY_OF_REGISTRATION}"] [data-test="event"]`);
    await pressEnterOn(chip.element);
    await expect.poll(focused).toBe('detail-title');
    expect(detailsBox(w).top).toBeGreaterThanOrEqual(0);
    expect(detailsBox(w).top).toBeLessThan(PHONE.height / 2);
    await pressEnterOn(w.get('[data-test="close"]').element);
    await expect.poll(() => document.activeElement).toBe(chip.element);
  });

  it('leaves focus and the page where they are when the details open beside the grid', async () => {
    await page.viewport(WIDE.width, WIDE.height);
    const w = await render([REGISTRATION]);
    const chip = w.get(`[data-day="${THIRD_DAY_OF_REGISTRATION}"] [data-test="event"]`);
    await pressEnterOn(chip.element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(true);
    await flushPromises();
    expect(document.activeElement).toBe(chip.element);
    expect(window.scrollY).toBe(0);
  });

  it('moves focus from an upcoming date to its details, and back to it once they close', async () => {
    const w = await render();
    await pressEnterOn(w.get('[data-test="upcoming-item"]').element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(true);
    await expect.poll(focused).toBe('detail-title');
    await pressEnterOn(w.get('[data-test="close"]').element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(false);
    await expect.poll(focused).toBe('upcoming-item');
    expect(document.activeElement).toBe(w.get('[data-test="upcoming-item"]').element);
  });

  it('moves focus back to the date in the month once its details close on Escape', async () => {
    const w = await render();
    await inMonth(w);
    const chip = w.get(`[data-day="${BUSY_DAY}"] [data-test="event"]`);
    await pressEnterOn(chip.element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(true);
    (w.get('[data-test="close"]').element as HTMLElement).focus();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(false);
    await expect.poll(focused).toBe('event');
    expect(document.activeElement).toBe(chip.element);
  });

  it('moves focus back to the day of a multi-day event that opened its details, not to its first day', async () => {
    const w = await render([REGISTRATION]);
    const opener = w.get(`[data-day="${THIRD_DAY_OF_REGISTRATION}"] [data-test="event"]`);
    await pressEnterOn(opener.element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="close"]').element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(false);
    await expect.poll(focusedDay).toBe(THIRD_DAY_OF_REGISTRATION);
    expect(document.activeElement).toBe(opener.element);
  });

  it('moves focus to the week picker once the details close after the day that opened them left the screen', async () => {
    const w = await render([REGISTRATION]);
    await pressEnterOn(w.get(`[data-day="${THIRD_DAY_OF_REGISTRATION}"] [data-test="event"]`).element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="next"]').element);
    await expect.poll(() => w.find(`[data-day="${NEXT_MONDAY}"] [data-test="event"]`).exists()).toBe(true);
    await pressEnterOn(w.get('[data-test="close"]').element);
    await expect.poll(() => w.find('[data-test="detail"]').exists()).toBe(false);
    await expect.poll(focused).toBe('range');
  });
});
