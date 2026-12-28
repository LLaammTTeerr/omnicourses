import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../fonts.css';
import '../styles.css';
import { capitalsCentre, centre, loadLabelFont } from '../testing/alignment.js';
import '../forced-colours.css';
import { onScreen } from '../testing/on-screen.js';
import { setup } from '../testing/signed-in.js';
import { applyTextSpacing } from '../testing/text-spacing.js';
import CalendarView from './CalendarView.vue';
import { calendar, event, HOLIDAY, REGISTRATION, TERM_END, TERM_START } from './testing/fixtures.js';

const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const DAYS_IN_WEEK = 7;
const OFF_AXIS_MAX_PX = 0.5;
const WIDTHS_OF_BOTH_WEEK_FORMS = [360, 1000];
const VIEWPORT = { width: 1280, height: 800 };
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

  beforeEach(async () => {
    await page.viewport(VIEWPORT.width, VIEWPORT.height);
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
    await onScreen(() => expect(wrapper!.find('[data-test="week"]').exists()).toBe(true));
    return wrapper;
  }

  it.each([360, 1280])('shows a two-day event once in the week, over both days, its whole title with wider spacing at %i px', async (width) => {
    const spacing = applyTextSpacing();
    try {
      const w = await render(width);
      const cards = w.findAll('[data-test="event"]').filter((card) => card.attributes('title') === LONG.title);
      expect(cards).toHaveLength(1);
      const painted = cards[0]!.get<HTMLElement>('.stretch').element;
      const card = (painted.offsetWidth ? painted : cards[0]!.element).getBoundingClientRect();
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

  it.each(WIDTHS_OF_BOTH_WEEK_FORMS)('shows seven days of one width with no sideways scroll at %i px, today among them', async (width) => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const w = await render(width);
    const scroll = w.get('.cal-scroll').element;
    expect(scroll.scrollWidth).toBeLessThanOrEqual(scroll.clientWidth);
    const days = w.findAll('.cal-cell').map(({ element }) => element.getBoundingClientRect());
    expect(days).toHaveLength(DAYS_IN_WEEK);
    for (const day of days) expect(day.width).toBeCloseTo(days[0]!.width, 0);
    expect(days.at(-1)!.right).toBeLessThanOrEqual(scroll.getBoundingClientRect().right + 1);
  });

  it.each(WIDTHS_OF_BOTH_WEEK_FORMS)('changes the box of nothing in the week or the month when a date is hovered or opened at %i px', async (width) => {
    await page.viewport(width, VIEWPORT.height);
    const w = await render(width, [REGISTRATION, HOLIDAY]);
    const boxes = () => w.findAll('.cal-wrap *').map(({ element }) => {
      const { x, y, width: across, height } = element.getBoundingClientRect();
      return [x, y, across, height].map(Math.round).join(' ');
    });
    for (const mode of ['week', 'month']) {
      await w.get(`[data-test="tab-${mode}"]`).trigger('click');
      await userEvent.hover(w.get('h1').element);
      const still = boxes();
      for (const target of w.findAll('[data-test="event"], [data-test="upcoming-item"], .cal-md .n').slice(0, DAYS_IN_WEEK)) {
        await userEvent.hover(target.element);
        expect(boxes()).toEqual(still);
      }
      const bar = w.get('[data-test="event"]');
      await bar.trigger('click');
      expect(bar.classes()).toContain('on');
      expect(boxes()).toEqual(still);
      await userEvent.keyboard('{Escape}');
      await onScreen(() => expect(w.find('dialog[open]').exists()).toBe(false));
    }
  });

  it.each(WIDTHS_OF_BOTH_WEEK_FORMS)('puts every icon on one axis with its label, in the week, the month and the key at %i px', async (width) => {
    await loadLabelFont();
    await page.viewport(width, VIEWPORT.height);
    const w = await render(width, [REGISTRATION]);
    const offAxis = (pair: string, label: string) => {
      const box = w.get(pair);
      return Math.abs(centre(box.get('.icon').element) - capitalsCentre(box.get<HTMLElement>(label).element));
    };
    expect(offAxis('.cal-ev', '.event-title')).toBeLessThanOrEqual(OFF_AXIS_MAX_PX);
    expect(offAxis('.cal-key li', 'span:last-child')).toBeLessThanOrEqual(OFF_AXIS_MAX_PX);
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(offAxis('.cal-chip', '.event-title')).toBeLessThanOrEqual(OFF_AXIS_MAX_PX);
  });

  it('ends the title of a date late in a phone week above the end of its bar, on one line where it fits', async () => {
    const w = await render(360, [event({ id: 'zz-late', kind: 'holiday', startsOn: '2026-11-13', title: 'Nghỉ Tết Dương lịch' })]);
    const title = w.get<HTMLElement>('.event-title').element;
    const lines = document.createRange();
    lines.selectNodeContents(title);
    expect(lines.getClientRects()).toHaveLength(1);
    expect(title.getBoundingClientRect().right).toBeCloseTo(w.get('.stretch').element.getBoundingClientRect().right, 0);
  });

  it('scrolls the month to today where the seven days do not fit, back on Next, and to today again on Previous', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const w = await render(360);
    await w.get('[data-test="tab-month"]').trigger('click');
    const scroll = w.get('.cal-scroll').element;
    expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth);
    const todayInView = () => onScreen(() => {
      const box = scroll.getBoundingClientRect();
      const today = w.get('[data-day="2026-11-15"]').element.getBoundingClientRect();
      expect(today.left).toBeGreaterThanOrEqual(box.left);
      expect(today.right).toBeLessThanOrEqual(box.right + 1);
    });
    await todayInView();
    await w.get('[data-test="next"]').trigger('click');
    await onScreen(() => expect(scroll.scrollLeft).toBe(0));
    await w.get('[data-test="prev"]').trigger('click');
    await todayInView();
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
