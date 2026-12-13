import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import CalendarView from './CalendarView.vue';
import { calendar, event } from './testing/fixtures.js';

const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const BUSY_DAY = '2026-11-18';
const EVENTS_ON_BUSY_DAY = 5;
const EVENTS = Array.from({ length: EVENTS_ON_BUSY_DAY }, (_unused, i) => event({ id: `zz-${i}`, kind: 'other', startsOn: BUSY_DAY, title: `Sự kiện thử ${i + 1}` }));

describe('CalendarView in a real browser: where focus goes when the pressed control goes away (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_12_NOV_10AM_IN_VIETNAM);
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  async function render(): Promise<VueWrapper> {
    mockApi({ 'GET /academic-calendar': calendar(EVENTS) });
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
});
