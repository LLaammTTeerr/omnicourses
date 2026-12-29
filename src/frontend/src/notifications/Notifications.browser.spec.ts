import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../fonts.css';
import '../styles.css';
import { capitalsCentre, centre, loadLabelFont } from '../testing/alignment.js';
import { onScreen } from '../testing/on-screen.js';
import { setup } from '../testing/signed-in.js';
import NotificationsView from './NotificationsView.vue';
import { list, REGISTRATION_EVENT, SOON, TERM, TRANSCRIPT } from './testing/fixtures.js';
import { mockApi } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';

const PHONE = 360;
const OFF_AXIS_MAX_PX = 0.5;
const DESKTOP = 1280;
const HEIGHT = 800;

const LONG = {
  ...SOON,
  id: 'zz-long',
  event: { ...REGISTRATION_EVENT, title: 'Đăng ký học phần học kỳ 2 năm học 2026–2027 dành cho sinh viên chương trình Cử nhân tài năng và chương trình tiên tiến' },
};

describe('NotificationsView layout in a real browser', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(async () => {
    await page.viewport(DESKTOP, HEIGHT);
    host.remove();
  });

  async function render(width: number) {
    await page.viewport(width, HEIGHT);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(list([LONG, TERM, TRANSCRIPT])));
    const app = await setup('/notifications');
    wrapper = mount(NotificationsView, { attachTo: host, global: { plugins: [app.pinia, app.router], stubs: { 'transition-group': false } } });
    await onScreen(() => expect(wrapper!.findAll('[data-test="notification"]')).toHaveLength(3));
    return wrapper;
  }

  const box = (el: Element) => el.getBoundingClientRect();

  it.each([PHONE, DESKTOP])('fits %i px with no sideways scroll, every action inside its notification', async (width) => {
    const w = await render(width);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
    for (const item of w.findAll('[data-test="notification"]')) {
      const outer = box(item.element);
      for (const action of item.findAll('a, button')) {
        const inner = box(action.element);
        expect(inner.left).toBeGreaterThanOrEqual(outer.left);
        expect(inner.right).toBeLessThanOrEqual(outer.right);
      }
    }
  });

  it('puts the due day and the time on the line of the title on a desktop, and under it on a phone', async () => {
    const desk = await render(DESKTOP);
    const deskItem = desk.findAll('[data-test="notification"]')[1]!;
    expect(box(deskItem.get('.note-due').element).left).toBeGreaterThanOrEqual(box(deskItem.get('h2').element).right);
    expect(box(deskItem.get('time').element).left).toBeGreaterThanOrEqual(box(deskItem.get('.note-due').element).right);
    desk.unmount();

    const phone = await render(PHONE);
    const phoneItem = phone.findAll('[data-test="notification"]')[0]!;
    for (const part of ['.note-due', 'time']) expect(box(phoneItem.get(part).element).top).toBeGreaterThanOrEqual(box(phoneItem.get('h2').element).bottom);
  });

  it.each([PHONE, DESKTOP])('lines up the due days and the times of all notifications at %i px', async (width) => {
    const w = await render(width);
    for (const part of ['.note-due', '.note-actions']) {
      const starts = w.findAll(part).map(({ element }) => Math.round(box(element).left));
      expect(new Set(starts).size, part).toBe(1);
    }
  });

  it.each([PHONE, DESKTOP])('keeps every box in place when a notification is hovered or marked read at %i px', async (width) => {
    const w = await render(width);
    const boxes = () => w.findAll('.note, .note-icon, .note-title, .note-due, .note-time, .note-actions a').map(({ element }) => {
      const { x, y, width: across, height } = box(element);
      return [x, y, across, height].map(Math.round).join(' ');
    });
    const still = boxes();
    for (const item of w.findAll('[data-test="notification"]')) {
      await userEvent.hover(item.element);
      expect(boxes()).toEqual(still);
    }
    const marks = w.findAll('[data-test="mark-read"]');
    await marks[0]!.trigger('click');
    await onScreen(() => expect(w.findAll('[data-test="mark-read"]')).toHaveLength(marks.length - 1));
    expect(boxes()).toEqual(still);
  });

  it('folds a notification away once it is read among the unread ones, and keeps the focus on the page', async () => {
    const w = await render(PHONE);
    await w.get('[data-test="filter-unread"]').trigger('click');
    await onScreen(() => expect(w.findAll('[data-test="notification"]')).toHaveLength(2));
    const row = w.get('[data-test="notification"]').element as HTMLElement;
    const height = box(row).height;
    await w.get('[data-test="mark-read"]').trigger('click');
    expect(row.inert).toBe(true);
    await expect.poll(() => row.isConnected && box(row).height > 0 && box(row).height < height, { interval: 5 }).toBe(true);
    await expect.poll(() => row.isConnected).toBe(false);
    expect(focused()).toBe('filter-unread');
    expect(w.findAll('[data-test="notification"]')).toHaveLength(1);
  });

  it('puts the icon, the title, the due day and the time of a row on one axis on a desktop', async () => {
    await loadLabelFont();
    const row = (await render(DESKTOP)).findAll('[data-test="notification"]')[1]!;
    const axis = centre(row.get('.note-icon .icon').element);
    for (const part of ['.note-title a', '.note-due', '.note-time']) {
      expect(Math.abs(capitalsCentre(row.get<HTMLElement>(part).element) - axis), part).toBeLessThanOrEqual(OFF_AXIS_MAX_PX);
    }
  });

  it('opens the calendar from anywhere on the row of a school date', async () => {
    const w = await render(DESKTOP);
    const row = box(w.findAll('[data-test="notification"]')[1]!.element);
    const onDueDay = document.elementFromPoint(row.left + row.width / 2, row.top + row.height / 2);
    expect(onDueDay?.closest('a')?.getAttribute('href')).toBe('/calendar');
  });
});

describe('NotificationsView in a real browser: where focus goes once the last older page is in (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  it('moves focus from "Older" to the first notification it brought in', async () => {
    let page = 0;
    mockApi({ 'GET /notifications/unread-count': { unread: 0 }, 'GET /notifications': () => Response.json(page++ ? list([TRANSCRIPT]) : list([SOON, TERM], TERM.createdAt)) });
    const app = await setup('/notifications');
    wrapper = mount(NotificationsView, { attachTo: document.body, global: { plugins: [app.pinia, app.router], stubs: { 'transition-group': false } } });
    await expect.poll(() => wrapper!.find('[data-test="older"]').exists()).toBe(true);
    await pressEnterOn(wrapper.get('[data-test="older"]').element);
    await expect.poll(() => wrapper!.findAll('[data-test="notification"]')).toHaveLength(3);
    await expect.poll(focused).toBe('link-audit');
    expect(wrapper.findAll('[data-test="notification"]')[2]!.element.contains(document.activeElement)).toBe(true);
  });
});
