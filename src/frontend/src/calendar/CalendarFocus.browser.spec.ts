import { mount, type VueWrapper } from '@vue/test-utils';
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
const PHONE = { width: 390, height: 640 };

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

  const closeButton = (w: VueWrapper) => w.get('dialog[open] .dialog-close').element;
  const detailShown = (w: VueWrapper) => w.find('[data-test="detail"]').exists();

  it.each(['week', 'month'])('opens the details of a date pressed in the %s in a drawer on the screen of a phone, and gives focus back once it closes', async (mode) => {
    await page.viewport(PHONE.width, PHONE.height);
    const w = await render([REGISTRATION]);
    if (mode === 'month') await inMonth(w);
    const opener = w.get('[data-test="event"]').element;
    await pressEnterOn(opener);
    await expect.poll(() => detailShown(w)).toBe(true);
    const drawer = w.get('dialog[open]').element;
    expect(drawer.contains(document.activeElement)).toBe(true);
    await expect.poll(() => drawer.getBoundingClientRect().bottom).toBeLessThanOrEqual(PHONE.height + 1);
    await pressEnterOn(closeButton(w));
    await expect.poll(() => detailShown(w)).toBe(false);
    await expect.poll(() => document.activeElement).toBe(opener);
  });

  it('gives focus to the bar of an upcoming date once its details close, since the week moved to it', async () => {
    const w = await render();
    await pressEnterOn(w.get('[data-test="upcoming-item"]').element);
    await expect.poll(() => detailShown(w)).toBe(true);
    await pressEnterOn(closeButton(w));
    await expect.poll(() => detailShown(w)).toBe(false);
    await expect.poll(() => document.activeElement).toBe(w.get('[data-test="event"]').element);
  });

  it('closes the details on Escape and gives focus back to the date in the month', async () => {
    const w = await render();
    await inMonth(w);
    const opener = w.get('[data-test="event"]').element;
    await pressEnterOn(opener);
    await expect.poll(() => detailShown(w)).toBe(true);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => detailShown(w)).toBe(false);
    await expect.poll(() => document.activeElement).toBe(opener);
  });
});
