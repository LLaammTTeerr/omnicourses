import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLocale } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import CalendarView from './CalendarView.vue';
import { CALENDAR_MESSAGES } from './messages.js';
import { calendar, event, EXAMS, HOLIDAY, REGISTRATION, TERM_END, TERM_START } from './testing/fixtures.js';

const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const SUNDAY_15_NOV_10AM_IN_VIETNAM = new Date('2026-11-15T03:00:00Z');
const MONDAY_16_NOV_10AM_IN_VIETNAM = new Date('2026-11-16T03:00:00Z');
const MONDAY_30_NOV_10AM_IN_VIETNAM = new Date('2026-11-30T03:00:00Z');
const MONTHS_IN_A_YEAR = 12;

let wrapper: VueWrapper | undefined;

async function render(answer: unknown = calendar()) {
  const fetch = mockApi({ 'GET /academic-calendar': answer });
  const app = await setup('/calendar');
  wrapper = mount(CalendarView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch, ...app };
}

const text = (w: VueWrapper, test: string) => w.get(`[data-test="${test}"]`).text();
const cell = (w: VueWrapper, day: string) => w.get(`[data-day="${day}"]`);
const placed = (el: Element, name: string) => Number((el as HTMLElement).style.getPropertyValue(name));

function eventsOn(w: VueWrapper, day: string) {
  const shown = cell(w, day).element;
  const column = placed(shown, '--column');
  return w.findAll('[data-test="event"]').filter(({ element }) => {
    const first = placed(element, '--column');
    return element.parentElement === shown.parentElement && first <= column && column < first + placed(element, '--span');
  });
}
const drawer = (w: VueWrapper) => w.get('dialog[open]');
const closeDrawer = async (w: VueWrapper) => {
  drawer(w).element.dispatchEvent(new Event('cancel', { cancelable: true }));
  await flushPromises();
};

function catchDownloads() {
  const create = vi.fn((_: Blob) => 'blob:zz');
  Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
  const downloads: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
  return { create, downloads };
}

describe('CalendarView (F10 school dates)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_12_NOV_10AM_IN_VIETNAM);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens on this week with its term week, and draws each school date once, over the days it covers', async () => {
    const { w, fetch } = await render();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(text(w, 'range')).toBe('9/11 – 15/11');
    expect(text(w, 'subtitle')).toBe('HK1 2026–2027 · Tuần 10');
    expect(w.get('[data-test="today"]').attributes('disabled')).toBeDefined();
    expect(eventsOn(w, '2026-11-09')).toHaveLength(0);
    const shown = w.findAll('[data-test="event"]');
    expect(shown).toHaveLength(1);
    const first = shown[0]!;
    expect(first.get('.sr-only').text()).toBe(CALENDAR_MESSAGES.vi.kinds.registration);
    expect(first.find('.icon').exists()).toBe(true);
    expect(first.get('.event-title').text()).toBe('Đăng ký học phần học kỳ 2');
    expect(first.text()).not.toMatch(/\d\/\d|HK2/);
    expect(first.classes()).toContain('action');
    expect(first.classes()).toContain('runs-on');
    expect(first.classes()).not.toContain('cont');
    expect(cell(w, '2026-11-12').classes()).toContain('today');
    expect(eventsOn(w, '2026-11-15')).toHaveLength(1);
  });

  it('puts the calendar grid in the tab order with a name, so a keyboard can scroll it when no date in it takes focus', async () => {
    const { w } = await render();
    expect(w.get('.cal-scroll').attributes()).toMatchObject({ role: 'region', tabindex: '0', 'aria-label': CALENDAR_MESSAGES.vi.grid });
  });

  it('opens on the week holding today on a weekend, with today marked', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const { w } = await render();
    expect(text(w, 'range')).toBe('9/11 – 15/11');
    expect(cell(w, '2026-11-15').classes()).toContain('today');
    expect(w.get('[data-test="today"]').attributes('disabled')).toBeDefined();
  });

  it.each([
    ['a school day', THURSDAY_12_NOV_10AM_IN_VIETNAM],
    ['a Monday whose week ends in the next month', MONDAY_30_NOV_10AM_IN_VIETNAM],
  ])('comes back from the week view to the month that was shown, on %s', async (_when, now) => {
    vi.setSystemTime(now);
    const { w } = await render();
    await w.get('[data-test="tab-month"]').trigger('click');
    for (let shown = 0; shown < MONTHS_IN_A_YEAR; shown += 1) {
      const month = text(w, 'range');
      await w.get('[data-test="tab-week"]').trigger('click');
      await w.get('[data-test="tab-month"]').trigger('click');
      expect(text(w, 'range')).toBe(month);
      await w.get('[data-test="next"]').trigger('click');
    }
  });

  it.each([
    ['next', 3, '30/11 – 6/12', 'Tháng 12, 2026'],
    ['prev', 2, '26/10 – 1/11', 'Tháng 10, 2026'],
  ])('shows the month of the week moved to with %s, though it still touches the month left behind', async (arrow, presses, range, month) => {
    const { w } = await render();
    for (let pressed = 0; pressed < presses; pressed += 1) await w.get(`[data-test="${arrow}"]`).trigger('click');
    expect(text(w, 'range')).toBe(range);
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(text(w, 'range')).toBe(month);
  });

  it('comes back to the month after opening a week of it from a day that runs into the next month', async () => {
    const { w } = await render();
    await w.get('[data-test="tab-month"]').trigger('click');
    await cell(w, '2026-11-30').get('.n').trigger('click');
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(text(w, 'range')).toBe('Tháng 11, 2026');
  });

  it('takes the new day when the pointer reaches the unusable Today button on a page that stayed in view', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const { w } = await render();
    vi.setSystemTime(MONDAY_16_NOV_10AM_IN_VIETNAM);
    w.get('[data-test="today"]').element.dispatchEvent(new Event('pointerover', { bubbles: true }));
    await flushPromises();
    expect(w.get('[data-test="today"]').attributes('disabled')).toBeUndefined();
  });

  it('takes the new day when the page is seen again after midnight', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const { w } = await render();
    vi.setSystemTime(MONDAY_16_NOV_10AM_IN_VIETNAM);
    document.dispatchEvent(new Event('visibilitychange'));
    await flushPromises();
    expect(cell(w, '2026-11-15').classes()).not.toContain('today');
    await w.get('[data-test="today"]').trigger('click');
    expect(text(w, 'range')).toBe('16/11 – 22/11');
    expect(cell(w, '2026-11-16').classes()).toContain('today');
  });

  it('takes the new day at the next press on a page that stayed in view over midnight', async () => {
    vi.setSystemTime(SUNDAY_15_NOV_10AM_IN_VIETNAM);
    const { w } = await render();
    vi.setSystemTime(MONDAY_16_NOV_10AM_IN_VIETNAM);
    await w.get('[data-test="next"]').trigger('click');
    await w.get('[data-test="today"]').trigger('click');
    expect(text(w, 'range')).toBe('16/11 – 22/11');
    expect(cell(w, '2026-11-16').classes()).toContain('today');
  });

  it('moves between weeks and months without asking the API again', async () => {
    const { w, fetch } = await render();
    await w.get('[data-test="next"]').trigger('click');
    expect(text(w, 'range')).toBe('16/11 – 22/11');
    expect(text(w, 'subtitle')).toBe('HK1 2026–2027 · Tuần 11');
    expect(eventsOn(w, '2026-11-16')[0]!.classes()).toContain('cont');
    expect(eventsOn(w, '2026-11-20').map((e) => e.get('.event-title').text())).toEqual(['Đăng ký học phần học kỳ 2', 'Nghỉ ngày Nhà giáo Việt Nam']);
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(text(w, 'range')).toBe('Tháng 11, 2026');
    expect(text(w, 'subtitle')).toBe('Năm học 2026–2027');
    await w.get('[data-test="next"]').trigger('click');
    await w.get('[data-test="next"]').trigger('click');
    expect(text(w, 'range')).toBe('Tháng 1, 2027');
    expect(eventsOn(w, '2027-01-01').map((e) => e.get('.event-title').text())).toEqual(['Thi cuối kỳ HK1']);
    await w.get('[data-test="today"]').trigger('click');
    expect(text(w, 'range')).toBe('Tháng 11, 2026');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('shows at most three dates a day in the month, and opens that week from the day', async () => {
    const extra = ['a', 'b', 'c'].map((id) => event({ id, kind: 'other', startsOn: '2026-11-20', title: `Mốc ${id}` }));
    const { w } = await render(calendar([REGISTRATION, HOLIDAY, ...extra]));
    await w.get('[data-test="tab-month"]').trigger('click');
    const day = cell(w, '2026-11-20');
    expect(eventsOn(w, '2026-11-20')).toHaveLength(3);
    expect(day.get('.more').text()).toBe('+2');
    expect(day.get('.more').attributes('aria-label')).toBe('2 mốc khác vào thứ Sáu, 20/11/2026, mở tuần đó');
    expect(day.get('.n').attributes('aria-label')).toBe('thứ Sáu, 20/11/2026');
    await day.get('.n').trigger('click');
    expect(w.find('[data-test="week"]').exists()).toBe(true);
    expect(text(w, 'range')).toBe('16/11 – 22/11');
  });

  it('names each day of the month by the number it shows, with no leading zero, in each language', async () => {
    const { w, pinia } = await render();
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(cell(w, '2026-12-01').get('.n').attributes('aria-label')).toBe('thứ Ba, 1/12/2026');
    for (const lang of ['vi', 'en'] as const) {
      useLocale(pinia).set(lang);
      await flushPromises();
      for (const day of w.findAll('.cal-md .n')) expect(day.attributes('aria-label')!.split(/[\s,/]+/), day.text()).toContain(day.text());
    }
    useLocale(pinia).set('vi');
    await w.get('[data-test="next"]').trigger('click');
    expect(cell(w, '2027-01-01').get('.n').attributes('aria-label')).toBe('thứ Sáu, 1/1/2027');
  });

  it('spells the hidden day in the label for a screen reader, in each language and number', async () => {
    const extra = (n: number) => Array.from({ length: n }, (_, i) => event({ id: `x${i}`, kind: 'other', startsOn: '2026-11-20', title: `Mốc ${i}` }));
    const one = await render(calendar([REGISTRATION, HOLIDAY, ...extra(2)]));
    await one.w.get('[data-test="tab-month"]').trigger('click');
    expect(cell(one.w, '2026-11-20').get('.more').text()).toBe('+1');
    expect(cell(one.w, '2026-11-20').get('.more').attributes('aria-label')).toBe('1 mốc khác vào thứ Sáu, 20/11/2026, mở tuần đó');
    useLocale(one.pinia).set('en');
    await flushPromises();
    expect(cell(one.w, '2026-11-20').get('.more').attributes('aria-label')).toBe('1 more date on Fri, 20 Nov 2026, open that week');
    expect(cell(one.w, '2026-11-20').get('.n').attributes('aria-label')).toBe('Fri, 20 Nov 2026');
    one.w.unmount();

    const two = await render(calendar([REGISTRATION, HOLIDAY, ...extra(3)]));
    useLocale(two.pinia).set('en');
    await two.w.get('[data-test="tab-month"]').trigger('click');
    expect(cell(two.w, '2026-11-20').get('.more').attributes('aria-label')).toBe('2 more dates on Fri, 20 Nov 2026, open that week');
  });

  it('gives a screen reader the weekday in words in the headers and the detail drawer, and shows the short form', async () => {
    const { w, pinia } = await render();
    const friday = w.findAll('.cal-dh')[4]!;
    expect(friday.get('[aria-hidden="true"]').text()).toBe('T6');
    expect(friday.get('.sr-only').text()).toBe('thứ Sáu');
    await eventsOn(w, '2026-11-10')[0]!.trigger('click');
    const when = w.get('[data-test="detail"] .fact dd');
    expect(when.get('[aria-hidden="true"]').text()).toBe('T3, 10/11/2026 – T6, 20/11/2026');
    expect(when.get('.sr-only').text()).toBe('thứ Ba, 10/11/2026 – thứ Sáu, 20/11/2026');
    await closeDrawer(w);
    await w.get('[data-test="tab-month"]').trigger('click');
    const sunday = w.findAll('.cal-mh')[6]!;
    expect(sunday.get('[aria-hidden="true"]').text()).toBe('CN');
    expect(sunday.get('.sr-only').text()).toBe('Chủ nhật');
    useLocale(pinia).set('en');
    await flushPromises();
    expect(w.findAll('.cal-mh')[6]!.get('.sr-only').text()).toBe('Sunday');
  });

  it('lists only what comes after the days of the grid, so no date is on the screen twice', async () => {
    const { w } = await render();
    const listed = () => w.findAll('[data-test="upcoming-item"]').map((i) => i.get('.t').text());
    expect(listed()).toEqual([HOLIDAY.title, EXAMS.title, TERM_END.title]);
    expect(w.get('[data-test="upcoming-item"] .d').text()).toBe('20Th11');
    await w.get('[data-test="next"]').trigger('click');
    expect(eventsOn(w, '2026-11-20')).toHaveLength(2);
    expect(listed()).toEqual([EXAMS.title, TERM_END.title]);
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(listed()).toEqual([EXAMS.title, TERM_END.title]);
    await w.get('[data-test="next"]').trigger('click');
    expect(listed()).toEqual([TERM_END.title]);
  });

  it('never calls a date that is over upcoming, in a week of the past', async () => {
    const { w } = await render();
    for (let week = 0; week < 10; week++) await w.get('[data-test="prev"]').trigger('click');
    expect(text(w, 'range')).toBe('31/8 – 6/9');
    expect(w.findAll('[data-test="upcoming-item"]').map((i) => i.get('.t').text())).toEqual([REGISTRATION.title, HOLIDAY.title, EXAMS.title, TERM_END.title]);
  });

  it('says so when no date comes after the grid', async () => {
    const { w } = await render(calendar([TERM_START, REGISTRATION]));
    expect(w.find('[data-test="upcoming"]').exists()).toBe(false);
    expect(w.get('.cal-up').text()).toContain(CALENDAR_MESSAGES.vi.noUpcoming);
  });

  it('names in the key each kind on the grid, once, with the look its bar has', async () => {
    const { w } = await render();
    const key = () => w.findAll('[data-test="key"] li').map((kind) => [kind.text(), kind.get('.swatch').classes().at(-1)]);
    expect(key()).toEqual([[CALENDAR_MESSAGES.vi.kinds.registration, 'action']]);
    await w.get('[data-test="next"]').trigger('click');
    expect(key()).toEqual([[CALENDAR_MESSAGES.vi.kinds.registration, 'action'], [CALENDAR_MESSAGES.vi.kinds.holiday, 'off']]);
  });

  it('writes the title of a date that runs over several weeks of the month on the bar of each week', async () => {
    const { w } = await render(calendar([event({ id: 'zz-runs', kind: 'exam_period', startsOn: '2026-11-08', endsOn: '2026-11-24', title: 'Thi thử' })]));
    await w.get('[data-test="tab-month"]').trigger('click');
    const bars = w.findAll('[data-test="event"]');
    expect(bars.map((bar) => bar.classes().includes('untitled'))).toEqual(Array(4).fill(false));
    expect(bars.map((bar) => bar.get('.event-title').text())).toEqual(Array(4).fill('Thi thử'));
  });

  it('opens a date in the detail drawer with its days, term, notes and source', async () => {
    const { w } = await render();
    const [bar] = eventsOn(w, '2026-11-10');
    await bar!.trigger('click');
    const detail = drawer(w);
    expect(detail.get('h2').text()).toBe('Đăng ký học phần học kỳ 2');
    expect(detail.text()).toContain('Term 2 course registration');
    expect(detail.text()).toContain('T3, 10/11/2026 – T6, 20/11/2026');
    expect(detail.text()).toContain('11 ngày · Đang diễn ra, còn 8 ngày');
    expect(detail.text()).toContain('Học kỳ 2, 2026–2027');
    expect(detail.get('.notes').text()).toBe('Đăng ký trên cổng.\nKiểm tra lịch thi trước.');
    const source = detail.get('a[target="_blank"]');
    expect(source.attributes('href')).toBe(REGISTRATION.sourceUrl);
    expect(source.attributes('rel')).toBe('noopener noreferrer');
    expect(bar!.classes()).toContain('on');

    await closeDrawer(w);
    expect(w.find('[data-test="detail"]').exists()).toBe(false);
    expect(document.activeElement).toBe(bar!.element);
  });

  it('leads from a registration period to the plans, and from no other date', async () => {
    const { w } = await render();
    await eventsOn(w, '2026-11-10')[0]!.trigger('click');
    expect(drawer(w).get('[data-test="open-plans"]').attributes('href')).toBe('/plans');
    await closeDrawer(w);
    await w.get('[data-test="upcoming-item"]').trigger('click');
    expect(drawer(w).get('h2').text()).toBe(HOLIDAY.title);
    expect(drawer(w).find('[data-test="open-plans"]').exists()).toBe(false);
  });

  it.each([
    ['its last day', { startsOn: '2026-11-10' }, 'Hôm nay là ngày cuối', 'Last day today'],
    ['the day before its last', { startsOn: '2026-11-10', endsOn: '2026-11-13' }, 'Đang diễn ra, còn 1 ngày', 'On now, ends tomorrow'],
    ['its only day', { startsOn: '2026-11-12' }, 'Hôm nay', 'Today'],
  ])('says when a date now on ends, on %s', async (_when, days, vi, en) => {
    const { w, pinia } = await render(calendar([event({ id: 'zz-now', kind: 'other', title: 'Mốc thử', endsOn: '2026-11-12', ...days })]));
    await w.get('[data-test="event"]').trigger('click');
    const line = () => w.get('[data-test="detail"] .fact small').text().split(' · ')[1];
    expect(line()).toBe(vi);
    useLocale(pinia).set('en');
    await flushPromises();
    expect(line()).toBe(en);
  });

  it('puts the grid before the list, and says how soon a date starts in its details', async () => {
    const { w } = await render();
    const [upcoming, grid] = [w.get('[data-test="upcoming"]').element, w.get('[data-test="week"]').element];
    expect(grid.compareDocumentPosition(upcoming) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await w.findAll('[data-test="upcoming-item"]')[1]!.trigger('click');
    expect(w.get('[data-test="detail"] .fact small').text()).toBe('14 ngày · Còn 39 ngày');
  });

  it('moves the grid to a date picked from the list, and the focus to its bar once the details close', async () => {
    const { w } = await render();
    await w.findAll('[data-test="upcoming-item"]')[1]!.trigger('click');
    expect(text(w, 'range')).toBe('21/12 – 27/12');
    expect(text(w, 'subtitle')).toBe('HK1 2026–2027 · Tuần 16');
    await closeDrawer(w);
    expect(document.activeElement).toBe(eventsOn(w, '2026-12-21')[0]!.element);

    await w.get('[data-test="tab-month"]').trigger('click');
    await w.get('[data-test="upcoming-item"]').trigger('click');
    expect(text(w, 'range')).toBe('Tháng 1, 2027');
    expect(drawer(w).get('h2').text()).toBe(TERM_END.title);
  });

  it('does not call a date that has ended ongoing', async () => {
    const { w } = await render();
    for (let week = 0; week < 8; week++) await w.get('[data-test="prev"]').trigger('click');
    expect(text(w, 'range')).toBe('14/9 – 20/9');
    await eventsOn(w, '2026-09-14')[0]!.trigger('click');
    const detail = drawer(w);
    expect(detail.text()).toContain('Điều chỉnh đăng ký HK1');
    expect(detail.text()).toContain('5 ngày');
    expect(detail.get('.fact small').text()).toBe('5 ngày');
  });

  it('uses the English title in English, and the Vietnamese one when there is none', async () => {
    const { w, pinia } = await render();
    useLocale(pinia).set('en');
    await flushPromises();
    const [registration] = eventsOn(w, '2026-11-10');
    expect(registration!.text()).toContain('Term 2 course registration');
    expect(text(w, 'subtitle')).toBe('Term 1 2026–2027 · Week 10');
    await w.get('[data-test="upcoming-item"]').trigger('click');
    expect(drawer(w).get('h2').text()).toBe(HOLIDAY.title);
    expect(text(w, 'detail')).toContain('Whole year 2026–2027');
  });

  it('shows no week number when no term start is entered', async () => {
    const { w } = await render(calendar([REGISTRATION, TERM_END]));
    expect(text(w, 'subtitle')).toBe('Năm học 2026–2027');
    await w.get('[data-test="range"]').trigger('click');
    const options = w.findAll('[role="option"]');
    expect(options[0]!.text()).toContain('26/10');
    expect(options.some((o) => o.text().includes('Tuần'))).toBe(false);
  });

  it('picks a week across months when matching school dates bound the term', async () => {
    const { w, fetch } = await render(calendar([
      { ...TERM_START, startsOn: '2026-09-09', endsOn: '2026-09-09' },
      { ...TERM_END, startsOn: '2027-01-03', endsOn: '2027-01-08' },
    ]));
    const trigger = w.get('[data-test="range"]');
    expect(trigger.attributes('aria-controls')).toBeUndefined();
    await trigger.trigger('click');
    expect(trigger.attributes('aria-controls')).toBe('cal-picker');
    const options = w.findAll('[role="option"]');
    expect(options.map((o) => o.get('b').text())).toEqual(Array.from({ length: 18 }, (_, i) => `Tuần ${i + 1}`));
    expect(options[0]!.get('span').text()).toBe('7/9 – 13/9');
    expect(options[9]!.attributes('aria-selected')).toBe('true');
    expect(options[9]!.text()).toContain('nay');
    await options[17]!.trigger('click');
    expect(text(w, 'range')).toBe('4/1 – 10/1');
    expect(text(w, 'subtitle')).toBe('HK1 2026–2027 · Tuần 18');
    expect(w.find('[role="listbox"]').exists()).toBe(false);
    expect(trigger.attributes('aria-controls')).toBeUndefined();
    expect(document.activeElement).toBe(trigger.element);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { boundary: 'missing', ends: [] },
    { boundary: 'for another term or year', ends: [{ ...TERM_END, term: 2 as const }, { ...TERM_END, academicYear: 2025 }] },
    { boundary: 'before the start', ends: [{ ...TERM_END, startsOn: '2026-09-06', endsOn: '2026-09-06' }] },
  ])('keeps the displayed month weeks when the term end is $boundary', async ({ ends }) => {
    const { w } = await render(calendar([TERM_START, ...ends]));
    await w.get('[data-test="range"]').trigger('click');
    const options = w.findAll('[role="option"]');
    expect(options.map((o) => o.get('span').text())).toEqual([
      '26/10 – 1/11', '2/11 – 8/11', '9/11 – 15/11', '16/11 – 22/11', '23/11 – 29/11', '30/11 – 6/12',
    ]);
    expect(options[2]!.attributes('aria-selected')).toBe('true');
  });

  it('numbers every week of the displayed term in order when adjacent terms share a boundary week', async () => {
    vi.setSystemTime(new Date('2027-01-12T03:00:00Z'));
    const term1End = event({ id: 'e-end-1', kind: 'term_end', term: 1, startsOn: '2027-01-06', title: 'Kết thúc HK1' });
    const term2Start = event({ id: 'e-start-2', kind: 'term_start', term: 2, startsOn: '2027-01-07', title: 'Bắt đầu HK2' });
    const term2End = event({ id: 'e-end-2', kind: 'term_end', term: 2, startsOn: '2027-01-24', title: 'Kết thúc HK2' });
    const { w } = await render(calendar([TERM_START, term1End, term2Start, term2End]));
    await w.get('[data-test="range"]').trigger('click');
    const options = w.findAll('[role="option"]');
    expect(options.map((o) => o.get('b').text())).toEqual(['Tuần 1', 'Tuần 2', 'Tuần 3']);
    expect(options.map((o) => o.get('span').text())).toEqual(['4/1 – 10/1', '11/1 – 17/1', '18/1 – 24/1']);
  });

  it('moves through the range picker with ArrowDown and ArrowUp, and returns focus to the button on Escape', async () => {
    const { w } = await render();
    const trigger = w.get('[data-test="range"]');
    (trigger.element as HTMLElement).focus();
    await trigger.trigger('keydown', { key: 'ArrowDown' });
    await flushPromises();
    const picker = w.get('#cal-picker');
    const options = w.findAll('[role="option"]');
    expect(document.activeElement).toBe(w.get('[aria-selected="true"]').element);
    expect(document.activeElement?.querySelector('b')?.textContent).toBe('Tuần 10');

    await picker.trigger('keydown', { key: 'ArrowDown' });
    expect(document.activeElement?.querySelector('b')?.textContent).toBe('Tuần 11');
    await picker.trigger('keydown', { key: 'ArrowUp' });
    expect(document.activeElement).toBe(w.get('[aria-selected="true"]').element);
    await picker.trigger('keydown', { key: 'Home' });
    expect(document.activeElement).toBe(options[0]!.element);
    await picker.trigger('keydown', { key: 'End' });
    expect(document.activeElement).toBe(options.at(-1)!.element);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await flushPromises();
    expect(w.find('#cal-picker').exists()).toBe(false);
    expect(document.activeElement).toBe(trigger.element);
  });

  it.each([
    { lang: 'vi' as const, label: 'Thêm vào lịch của tôi', title: REGISTRATION.title, said: 'Đã tải về omnicourse-2026-2027.ics. Mở tệp để thêm các mốc vào lịch.' },
    { lang: 'en' as const, label: 'Add to my calendar', title: REGISTRATION.titleEn!, said: 'Downloaded omnicourse-2026-2027.ics. Open it to add the dates.' },
  ])('saves the school dates as a calendar file in the page language ($lang), and says so', async ({ lang, label, title, said }) => {
    const { create, downloads } = catchDownloads();
    const { w, pinia, fetch } = await render();
    useLocale(pinia).set(lang);
    await flushPromises();
    const button = w.get('[data-test="save-calendar"]');
    expect(button.text()).toBe(label);
    await button.trigger('click');
    expect(downloads).toEqual(['omnicourse-2026-2027.ics']);
    const saved = create.mock.calls[0]![0];
    expect(saved.type).toBe('text/calendar;charset=utf-8');
    expect(await saved.text()).toContain(`SUMMARY:${title}`);
    expect(useToast(pinia).message).toBe(said);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('names the calendar file by the day it is saved, not by the day the page was opened', async () => {
    const { downloads } = catchDownloads();
    const nextYear = event({ id: 'e-next-year', kind: 'registration', academicYear: 2027, startsOn: '2027-12-01', title: 'Đăng ký học phần' });
    const { w } = await render(calendar([REGISTRATION, nextYear]));
    vi.setSystemTime(new Date('2027-11-12T03:00:00Z'));
    await w.get('[data-test="save-calendar"]').trigger('click');
    expect(downloads).toEqual(['omnicourse-2027-2028.ics']);
  });

  it('keeps the view switch and the save button together at the end of the header', async () => {
    const { w } = await render();
    const actions = w.get('.page-head > .head-actions');
    expect(actions.find('[data-test="tab-week"]').exists()).toBe(true);
    expect(actions.find('[data-test="save-calendar"]').exists()).toBe(true);
  });

  it('keeps the calendar and says in one line that there are no school dates yet, with no made-up ones', async () => {
    const { w } = await render(calendar([]));
    expect(text(w, 'no-dates')).toContain('Chưa có lịch của trường');
    expect(w.findAll('[data-test="event"]')).toHaveLength(0);
    for (const part of ['tab-week', 'tab-month', 'range', 'today', 'prev', 'next']) expect(w.find(`[data-test="${part}"]`).exists()).toBe(true);
    expect(w.get('[data-test="no-dates"] a').attributes('href')).toBe('/guides');
    expect(w.find('[data-test="save-calendar"]').exists()).toBe(false);
    expect(w.find('[data-test="upcoming"]').exists()).toBe(false);
  });

  it('draws the grid of the current month when there are no school dates', async () => {
    const { w } = await render(calendar([]));
    expect(w.get('[data-test="tab-month"]').attributes('aria-pressed')).toBe('true');
    expect(w.find('[data-test="month"]').exists()).toBe(true);
    expect(cell(w, '2026-11-12').classes()).toContain('today');
    await w.get('[data-test="tab-week"]').trigger('click');
    expect(w.find('[data-test="week"]').exists()).toBe(true);
  });

  it('says loading failed on a 404, not that there are no school dates (the route exists since #108)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(status(404, { statusCode: 404, code: 'not_found', message: 'Cannot GET /api/academic-calendar' }));
    expect(w.get('[role="alert"]').text()).toContain('Không tải được lịch.');
    expect(w.find('[data-test="no-dates"]').exists()).toBe(false);
  });

  it('switches week and month with pressed buttons, not tabs', async () => {
    const { w } = await render();
    expect(w.findAll('[role="tab"], [role="tablist"]')).toHaveLength(0);
    expect(w.get('[data-test="tab-week"]').attributes('aria-pressed')).toBe('true');
    expect(w.get('[data-test="tab-month"]').attributes('aria-pressed')).toBe('false');
    await w.get('[data-test="tab-month"]').trigger('click');
    expect(w.get('[data-test="tab-week"]').attributes('aria-pressed')).toBe('false');
    expect(w.get('[data-test="tab-month"]').attributes('aria-pressed')).toBe('true');
  });

  it('sends a student with no program to pick one', async () => {
    const { w } = await render({ program: null, events: [] });
    expect(text(w, 'no-program')).toContain(CALENDAR_MESSAGES.vi.noProgram);
    expect(w.get('[data-test="no-program"] a').attributes('href')).toBe('/onboarding');
  });

  it('says when the dates could not be loaded, and tries again', async () => {
    const fetch = mockApi({ 'GET /academic-calendar': status(500) });
    const app = await setup('/calendar');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    wrapper = mount(CalendarView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain('Không tải được lịch.');
    fetch.mockImplementation(async () => Response.json(calendar([TERM_START])));
    await wrapper.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(text(wrapper, 'subtitle')).toBe('HK1 2026–2027 · Tuần 10');
  });
});
