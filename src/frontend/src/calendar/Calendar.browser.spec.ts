import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../styles.css';
import '../forced-colours.css';
import { setup } from '../testing/signed-in.js';
import { applyTextSpacing } from '../testing/text-spacing.js';
import CalendarView from './CalendarView.vue';
import { calendar, event, REGISTRATION, TERM_END, TERM_START } from './testing/fixtures.js';

const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const SUNDAY_15_NOV_10AM_IN_VIETNAM = new Date('2026-11-15T03:00:00Z');

const LONG = event({
  id: 'zz-long',
  kind: 'other',
  startsOn: '2026-11-11',
  endsOn: '2026-11-12',
  title: 'Hội thảo hướng nghiệp khoa Công nghệ Thông tin dành cho sinh viên năm ba và năm tư cùng các doanh nghiệp đối tác',
});

describe('CalendarView layout in a real browser', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_12_NOV_10AM_IN_VIETNAM);
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(() => {
    host.remove();
    vi.useRealTimers();
  });

  async function render(width: number, events = [REGISTRATION, LONG]) {
    host.style.width = `${width}px`;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(calendar(events)));
    const app = await setup('/calendar');
    wrapper = mount(CalendarView, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
    await vi.waitFor(() => expect(wrapper!.find('[data-test="week"]').exists()).toBe(true));
    return wrapper;
  }

  it.each([360, 1280])('shows a two-day event once in the week, over both days, its whole title with wider spacing at %i px', async (width) => {
    const spacing = applyTextSpacing();
    try {
      const w = await render(width);
      const cards = w.findAll('[data-test="event"]').filter((card) => card.attributes('title') === LONG.title);
      expect(cards).toHaveLength(1);
      const card = cards[0]!.element.getBoundingClientRect();
      const [first, last] = ['2026-11-11', '2026-11-12'].map((day) => w.get(`[data-day="${day}"]`).element.getBoundingClientRect());
      expect(card.left).toBeGreaterThanOrEqual(first!.left);
      expect(card.left).toBeLessThan(first!.right);
      expect(card.right).toBeLessThanOrEqual(last!.right);
      expect(card.right).toBeGreaterThan(last!.left);
      for (const card of cards) {
        const title = card.get<HTMLElement>('.event-title').element;
        expect(title.textContent).toBe(LONG.title);
        expect(title.scrollHeight).toBeLessThanOrEqual(title.clientHeight);
        expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth);
        expect(title.getBoundingClientRect().bottom).toBeLessThanOrEqual(card.element.getBoundingClientRect().bottom);
      }
    } finally {
      spacing.remove();
    }
  });

  it("marks the day it is in Vietnam as today while the browser's own date is still the day before", async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    expect(new Date().getDate()).toBe(14);
    const w = await render(1000);
    expect(w.get('.cal-cell.today').attributes('data-day')).toBe('2026-11-15');
  });

  it('scrolls the week to today on a phone, where the seven days do not fit', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const w = await render(360);
    const scroll = w.get('[data-test="week"]').element.parentElement!;
    expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth);
    await vi.waitFor(() => {
      const box = scroll.getBoundingClientRect();
      const today = w.get('[data-day="2026-11-15"]').element.getBoundingClientRect();
      expect(today.left).toBeGreaterThanOrEqual(box.left);
      expect(today.right).toBeLessThanOrEqual(box.right + 1);
    });
  });

  it('scrolls a phone week back to its Monday on Previous and Next, and to today on the way back', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const w = await render(360);
    const scroll = w.get('[data-test="week"]').element.parentElement!;
    await vi.waitFor(() => expect(scroll.scrollLeft).toBeGreaterThan(0));
    await w.get('[data-test="next"]').trigger('click');
    await vi.waitFor(() => expect(scroll.scrollLeft).toBe(0));
    await w.get('[data-test="prev"]').trigger('click');
    await vi.waitFor(() => {
      const box = scroll.getBoundingClientRect();
      const today = w.get('[data-day="2026-11-15"]').element.getBoundingClientRect();
      expect(today.left).toBeGreaterThanOrEqual(box.left);
      expect(today.right).toBeLessThanOrEqual(box.right + 1);
    });
  });

  it('keeps the focus ring on the pressed Week button', async () => {
    const w = await render(560);
    const week = w.get('[data-test="tab-week"]').element as HTMLButtonElement;
    expect(week.getAttribute('aria-pressed')).toBe('true');
    week.focus();
    expect(week.matches(':focus-visible')).toBe(true);
    const style = getComputedStyle(week);
    expect(style.outlineWidth).toBe('2px');
    expect(style.outlineStyle).toBe('solid');
  });

  it('fits the month grid in a 560px content area without scrolling sideways', async () => {
    const w = await render(560);
    await w.get('[data-test="tab-month"]').trigger('click');
    const scroll = w.get('[data-test="month"]').element.parentElement!;
    expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth);
  });

  it.each(['week', 'month'])('closes the %s picker when focus tabs to the calendar navigation', async (mode) => {
    const w = await render(360);
    await w.get(`[data-test="tab-${mode}"]`).trigger('click');
    const trigger = w.get<HTMLButtonElement>('[data-test="range"]').element;
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}{End}');
    expect(w.get('[role="listbox"]').element.contains(document.activeElement)).toBe(true);

    await userEvent.tab();

    expect(document.activeElement).toBe(w.get('[data-test="prev"]').element);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(w.find('[role="listbox"]').exists()).toBe(false);
  });

  it('tabs straight out of a multi-week term picker from the selected week and stays open when clicking inside the scrollable listbox', async () => {
    const w = await render(360, [TERM_START, REGISTRATION, TERM_END]);
    const trigger = w.get<HTMLButtonElement>('[data-test="range"]').element;
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    const listbox = w.get<HTMLElement>('[role="listbox"]').element;
    expect(listbox.scrollHeight).toBeGreaterThan(listbox.clientHeight);
    expect(document.activeElement?.querySelector('b')?.textContent).toBe('Tuần 10');

    await userEvent.click(listbox, { position: { x: 3, y: 30 } });
    expect(w.find('[role="listbox"]').exists()).toBe(true);

    await userEvent.keyboard('{ArrowDown}');
    await userEvent.tab();
    expect(document.activeElement).toBe(w.get('[data-test="prev"]').element);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(w.find('[role="listbox"]').exists()).toBe(false);
  });

  it('keeps the title of a long event on the screen while a phone scrolls along the week', async () => {
    const w = await render(360, [REGISTRATION]);
    const scroll = w.get('[data-test="week"]').element.parentElement!;
    const title = w.get('.cal-ev .event-title').element;
    scroll.scrollLeft = scroll.scrollWidth;
    const frame = scroll.getBoundingClientRect();
    await vi.waitFor(() => expect(title.getBoundingClientRect().left).toBeGreaterThanOrEqual(frame.left));
    expect(title.getBoundingClientRect().right).toBeLessThanOrEqual(frame.right);
  });

  it('keeps events that share days apart, in the week and in the month', async () => {
    const w = await render(1000);
    const boxes = () => w.findAll('[data-test="event"]').map(({ element }) => element.getBoundingClientRect());
    const apart = () => {
      const [a, b] = boxes();
      return a!.bottom <= b!.top || b!.bottom <= a!.top;
    };
    expect(apart()).toBe(true);
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(apart()).toBe(true);
  });

  it.each([360, 1280])('gives a past event a 24 by 24 pixel pointer target at %i px in month view', async (width) => {
    const w = await render(width);
    await w.get('[data-test="tab-month"]').trigger('click');
    const event = w.get(`.cal-chip[title="${LONG.title}"]`).element.getBoundingClientRect();
    const minimumTarget = 24;
    expect(event.width).toBeGreaterThanOrEqual(minimumTarget);
    expect(event.height).toBeGreaterThanOrEqual(minimumTarget);
  });
});
