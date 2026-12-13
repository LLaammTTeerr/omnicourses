import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../styles.css';
import { textContrast } from '../testing/contrast.js';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { CALENDAR_EVENT_KINDS } from './api.js';
import CalendarView from './CalendarView.vue';
import { calendar, event } from './testing/fixtures.js';

const THEMES = ['light', 'dark'] as const;
const TEXT_CONTRAST_MIN = 4.5;
const THURSDAY_12_NOV_10AM_IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const WEEK_OF_12_NOV = ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'];

const oneDateOfEachKind = () =>
  CALENDAR_EVENT_KINDS.map((kind, i) => event({ id: `e-${kind}`, kind, startsOn: WEEK_OF_12_NOV[i % WEEK_OF_12_NOV.length]!, title: `Mốc ${kind}` }));

let wrapper: VueWrapper | undefined;

async function render(theme: (typeof THEMES)[number]): Promise<VueWrapper> {
  document.documentElement.dataset.theme = theme;
  mockApi({ 'GET /academic-calendar': calendar(oneDateOfEachKind()) });
  const app = await setup('/calendar');
  const w = mount(CalendarView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  wrapper = w;
  await expect.poll(() => w.find('[data-test="week"]').exists()).toBe(true);
  return w;
}

describe('calendar colour pairs', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(THURSDAY_12_NOV_10AM_IN_VIETNAM);
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    delete document.documentElement.dataset.theme;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each(THEMES)('keeps the kind label of every school date at 4.5:1 in the week (%s)', async (theme) => {
    const w = await render(theme);
    const labels = w.findAll('.cal-ev .code span');
    expect(labels).toHaveLength(CALENDAR_EVENT_KINDS.length);
    for (const label of labels) expect(textContrast(label.element), label.text()).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  });

  it.each(THEMES)('keeps the days of the next and previous month at 4.5:1 in the month (%s)', async (theme) => {
    const w = await render(theme);
    await w.get('[data-test="tab-month"]').trigger('click');
    const outside = w.findAll('.cal-md.out .n');
    expect(outside.length).toBeGreaterThan(0);
    for (const day of outside) expect(textContrast(day.element), day.text()).toBeGreaterThanOrEqual(TEXT_CONTRAST_MIN);
  });
});
