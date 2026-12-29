import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import '../styles.css';
import '../forced-colours.css';
import App from '../App.vue';
import { useLocale } from '../locale.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { calendar, event, REGISTRATION } from './testing/fixtures.js';

const WIDEST_CLASSIC_SCROLLBAR = 17;
const LAPTOPS_AND_DESKTOPS = [1280, 1366, 1440, 1536, 1600].map((width) => width - WIDEST_CLASSIC_SCROLLBAR);
const LANDSCAPE_TABLET = 1194;
const PHONE = 390;
const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');

const DEFERRAL = event({ id: 'zz-deferral', kind: 'other', startsOn: '2026-11-12', title: 'Hạn xin hoãn thi', titleEn: 'Deadline to defer an examination' });

function brokenWords(title: Element): string[] {
  const text = title.firstChild as Text;
  return [...text.data.matchAll(/\S+/g)].filter(({ 0: word, index }) => {
    const range = document.createRange();
    range.setStart(text, index);
    range.setEnd(text, index + word.length);
    return range.getClientRects().length > 1;
  }).map(([word]) => word);
}

describe('the week grid in the app', () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_12_NOV_10AM_IN_VIETNAM);
  });

  afterEach(() => {
    wrapper?.unmount();
    vi.useRealTimers();
  });

  async function openAt(width: number): Promise<VueWrapper> {
    await page.viewport(width, 800);
    mockApi({ 'GET /academic-calendar': calendar([REGISTRATION, DEFERRAL]) });
    const app = await setup('/calendar');
    useLocale().set('en');
    wrapper = mount(App, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('[data-test="week"]').exists()).toBe(true);
    return wrapper;
  }

  it.each([LANDSCAPE_TABLET, ...LAPTOPS_AND_DESKTOPS])('shows all seven days without scrolling sideways at %i px', async (width) => {
    const grid = (await openAt(width)).get('.cal-scroll').element;
    expect(grid.scrollWidth).toBeLessThanOrEqual(grid.clientWidth);
  });

  it.each([PHONE, LANDSCAPE_TABLET, ...LAPTOPS_AND_DESKTOPS])('keeps every word of a title whole at %i px', async (width) => {
    const titles = (await openAt(width)).findAll('.event-title');
    expect(titles.length).toBeGreaterThan(1);
    expect(titles.flatMap(({ element }) => brokenWords(element))).toEqual([]);
  });

  it('leaves room beside the week of a phone for the outline of the open event', async () => {
    const view = await openAt(PHONE);
    await view.get('[data-test="event"]').trigger('click');
    await expect.poll(() => view.find('.cal-ev.on').exists()).toBe(true);
    const outlined = view.get('.cal-ev.on').element;
    const { outlineWidth, outlineOffset } = getComputedStyle(outlined);
    const reach = parseFloat(outlineWidth) + parseFloat(outlineOffset);
    const frame = view.get('.cal-scroll').element.getBoundingClientRect();
    expect(outlined.getBoundingClientRect().left - reach).toBeGreaterThanOrEqual(frame.left);
    expect(outlined.getBoundingClientRect().right + reach).toBeLessThanOrEqual(frame.right);
  });
});
