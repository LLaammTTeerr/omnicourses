import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from '../App.vue';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import { useAuth } from '../auth/store.js';
import { session } from '../auth/testing/fixtures.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 740;
const SCROLL_TOLERANCE_PX = 1;
const CURRENT_SESSION = session({ id: '00000000-0000-4000-8000-0000000000b1', current: true, createdAt: '2026-11-01T08:00:00.000Z' });

let wrapper: VueWrapper | undefined;
let host: HTMLDivElement | undefined;

async function mountSettings(sessions = [CURRENT_SESSION], paddingTop = 0) {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  const fetch = mockApi({
    'GET /auth/sessions': sessions,
    'GET /programs': { programs: [] },
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications/unread-count': { unread: 0 },
  });
  const { pinia, router } = await setup('/settings');
  host = document.createElement('div');
  if (paddingTop > 0) host.style.paddingTop = `${paddingTop}px`;
  document.body.append(host);
  wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await expect.poll(() => wrapper!.find('#user-id').exists() && wrapper!.find('[data-test="sessions"]').exists()).toBe(true);
  return { w: wrapper, fetch };
}

afterEach(() => {
  host?.remove();
  host = undefined;
  window.scrollTo(0, 0);
});

it('keeps the Settings user ID visible above the phone tabs on forward Tab', async () => {
  const { w } = await mountSettings([], PHONE_HEIGHT);
  const input = w.get<HTMLInputElement>('#user-id').element;
  w.get<HTMLDetailsElement>('[data-test="staff-access"]').element.open = true;
  const beforeField = w.get<HTMLElement>('[data-test="staff-access"] summary').element;
  const tabBar = w.get('.tabbar').element;
  const field = input.getBoundingClientRect();
  const bar = tabBar.getBoundingClientRect();
  beforeField.focus({ preventScroll: true });
  window.scrollBy(0, field.top - bar.top);

  await userEvent.tab();

  expect(document.activeElement).toBe(input);
  expect(input.selectionStart).toBe(0);
  expect(input.selectionEnd).toBe(input.value.length);
  const hit = input.getBoundingClientRect();
  expect(document.elementFromPoint(hit.left + hit.width / 2, hit.top + hit.height / 2)).toBe(input);
});

it('keeps the profile text the same size while its fields wait for the token exchange', async () => {
  const { w } = await mountSettings();
  const field = w.get('[data-test="class-name"]').element;
  const size = () => getComputedStyle(field).fontSize;
  const whenEditable = size();
  useAuth().unconfirmed = true;
  await expect.poll(() => field.hasAttribute('readonly')).toBe(true);
  expect(size()).toBe(whenEditable);
});

it('restores focus to Delete account without scrolling or deleting when dismissed after pointer or keyboard open', async () => {
  const { w, fetch } = await mountSettings();
  const trigger = w.findAll('#data button').find((b) => b.text().includes('Xóa tài khoản'))!.element as HTMLButtonElement;
  trigger.scrollIntoView({ block: 'center' });
  const scrollBefore = window.scrollY;
  expect(scrollBefore).toBeGreaterThan(0);

  await userEvent.click(trigger);
  await expect.poll(() => document.activeElement?.id).toBe('delete-password');
  expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

  await userEvent.keyboard('{Escape}');
  await expect.poll(() => w.find('dialog[open]').exists()).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

  await userEvent.click(trigger);
  await expect.poll(() => w.find('dialog[open]').exists()).toBe(true);
  await userEvent.click(w.get('dialog[open]').findAll('button').find((b) => b.text() === 'Giữ tài khoản')!.element);
  await expect.poll(() => w.find('dialog[open]').exists()).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(Math.abs(window.scrollY - scrollBefore)).toBeLessThanOrEqual(SCROLL_TOLERANCE_PX);

  trigger.focus({ preventScroll: true });
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => document.activeElement?.id).toBe('delete-password');
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => w.find('dialog[open]').exists()).toBe(false);
  expect(document.activeElement).toBe(trigger);

  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toEqual([]);
});


it('returns focus to the device’s Sign out button when dismissing its confirmation (#408)', async () => {
  const { w, fetch } = await mountSettings([CURRENT_SESSION, session()]);
  const trigger = w.get<HTMLButtonElement>('[data-test="sessions"] button[aria-label^="Đăng xuất"]').element;
  expect(document.activeElement).not.toBe(trigger);
  trigger.click();
  await expect.poll(() => w.find('dialog[aria-labelledby="revoke-title"][open]').exists()).toBe(true);

  await userEvent.keyboard('{Escape}');

  await expect.poll(() => w.find('dialog[aria-labelledby="revoke-title"][open]').exists()).toBe(false);
  expect(document.activeElement).toBe(trigger);
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toEqual([]);
});

describe('the size and place of what Settings shows', () => {
  const DESKTOP = [1280, 900] as const;
  const box = (element: Element) => element.getBoundingClientRect();

  afterEach(() => page.viewport(PHONE_WIDTH, PHONE_HEIGHT));

  it.each([DESKTOP, [PHONE_WIDTH, PHONE_HEIGHT]] as const)('gives every device one row of one height, with or without a button, at %i px', async (width, height) => {
    const { w } = await mountSettings([CURRENT_SESSION, session(), session({ id: '00000000-0000-4000-8000-0000000000b9', userAgent: null })]);
    await page.viewport(width, height);
    const rowHeights = w.findAll('[data-test="sessions"] tbody tr').map((row) => box(row.element).height);
    expect(rowHeights).toHaveLength(3);
    expect(Math.max(...rowHeights) - Math.min(...rowHeights)).toBeLessThanOrEqual(1);
    const actions = w.findAll('[data-test="sessions"] button').map((button) => box(button.element));
    expect(new Set(actions.map(({ height: h, width: wide, right }) => `${h} ${wide} ${right}`)).size).toBe(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });

  it('gives Sign out other devices, Export data and Delete account one height, on one right edge', async () => {
    const { w } = await mountSettings([CURRENT_SESSION, session()]);
    await page.viewport(...DESKTOP);
    const others = box(w.get('[data-test="sign-out-others"]').element);
    const [exports, deletes] = w.findAll('#data button').map((button) => box(button.element));
    expect([exports!.height, deletes!.height]).toEqual([others.height, others.height]);
    expect(exports!.top).toBe(deletes!.top);
    expect(deletes!.right).toBeCloseTo(others.right, 1);
  });

  it('moves nothing on hover', async () => {
    const { w } = await mountSettings([CURRENT_SESSION, session()]);
    await page.viewport(...DESKTOP);
    const controls = w.get('.settings-page').findAll('button, a, input, summary').map((control) => control.element as HTMLElement).filter((element) => element.checkVisibility());
    const boxes = () => controls.map((control) => [control.offsetLeft, control.offsetTop, control.offsetWidth, control.offsetHeight]);
    const before = boxes();
    for (const control of controls) {
      await userEvent.hover(control);
      expect(boxes()).toEqual(before);
    }
  });

  it('starts and ends the list of devices on the lines of its card', async () => {
    const { w } = await mountSettings([CURRENT_SESSION, session()]);
    await page.viewport(...DESKTOP);
    const card = box(w.get('#security').element);
    const row = box(w.get('[data-test="sessions"] thead tr').element);
    expect([row.left - card.left, card.right - row.right].map(Math.round)).toEqual([1, 1]);
    const words = document.createRange();
    words.selectNodeContents(w.get('[data-test="sessions"] th').element);
    expect(words.getBoundingClientRect().left).toBeCloseTo(box(w.get('#security-title').element).left, 0);
  });

  it('ends the profile card of a phone under its button while there is nothing to report', async () => {
    const { w } = await mountSettings();
    const gap = box(w.get('#profile').element).bottom - box(w.get('[data-test="profile-form"] [type="submit"]').element).bottom;
    expect(gap).toBeLessThanOrEqual(20);
  });
});
