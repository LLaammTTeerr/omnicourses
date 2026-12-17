import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from '../App.vue';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import { useLocale } from '../locale.js';
import '../styles.css';
import { mockApi, restoreMocksAfterCheckingCalls, status } from '../testing/fetch.js';
import { axeFindings } from '../testing/axe.js';
import { setup } from '../testing/signed-in.js';
import { list, SOON } from './testing/fixtures.js';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 780;
let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.clear();
  restoreMocksAfterCheckingCalls();
});

it.each([PHONE, DESKTOP])('opens recent notifications from the bell at %i px', async (width) => {
  const fetch = mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications': list(),
    'GET /notifications/unread-count': { unread: 2 },
  });
  await page.viewport(width, HEIGHT);
  const { pinia, router } = await setup('/notifications');
  useLocale().set('en');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  const bell = page.getByRole('button', { name: width === PHONE ? 'Notifications, 2 unread' : 'Notifications 2 unread', exact: true });
  await expect.element(bell).toBeVisible();
  expect(await axeFindings(['label-content-name-mismatch'])).toEqual([]);
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith('limit=5'))).toBe(false);
  const trigger = bell.element() as HTMLButtonElement;
  trigger.focus();
  await userEvent.keyboard('{Enter}');
  const preview = page.getByRole('dialog', { name: 'Recent notifications' });
  const recentLink = preview.getByRole('link', { name: /Course registration opens soon/ });
  await expect.element(recentLink).toBeVisible();
  expect(await axeFindings(['label-content-name-mismatch'])).toEqual([]);
  await expect.element(bell).toHaveAttribute('aria-expanded', 'true');
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith('limit=5'))).toBe(true);
  expect(recentLink.element().querySelector('time')?.dateTime).toBe(SOON.createdAt);
  const box = preview.element().getBoundingClientRect();
  expect(box.left).toBeGreaterThanOrEqual(0);
  expect(box.right).toBeLessThanOrEqual(width);
  expect(box.bottom).toBeLessThanOrEqual(HEIGHT);

  await userEvent.keyboard('{Escape}');
  await expect.element(preview).not.toBeInTheDocument();
  await expect.element(bell).toHaveFocus();

  await bell.click();
  await preview.getByRole('link', { name: 'View all notifications' }).click();
  await expect.element(preview).not.toBeInTheDocument();
  expect(router.currentRoute.value.name).toBe('notifications');
});

it('retries a failed preview and updates the open unread inbox after marking everything read', async () => {
  let recentFailed = false;
  let allRead = false;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications': (_init: RequestInit | undefined, url: string) => {
      const query = new URL(url, 'http://localhost').searchParams;
      if (query.get('limit') === '5' && !recentFailed) {
        recentFailed = true;
        return status(503)();
      }
      return Response.json(query.get('unread') === 'true' ? list([SOON]) : list());
    },
    'GET /notifications/unread-count': () => Response.json({ unread: allRead ? 0 : 1 }),
    'POST /notifications/read-all': () => {
      allRead = true;
      return Response.json({ unread: 0 });
    },
  });
  await page.viewport(DESKTOP, HEIGHT);
  const { pinia, router } = await setup('/notifications');
  useLocale().set('en');
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });

  await page.getByRole('button', { name: 'Unread', exact: true }).click();
  const bell = page.getByRole('button', { name: 'Notifications 1 unread', exact: true });
  const preview = page.getByRole('dialog', { name: 'Recent notifications' });
  await bell.click();
  await expect.element(preview.getByRole('alert')).toHaveTextContent('Notifications could not be loaded. Try again');
  await preview.getByRole('button', { name: 'Try again' }).click();
  await expect.element(preview.getByRole('heading', { name: 'Recent notifications' })).toHaveFocus();
  await expect.element(preview.getByRole('link', { name: /Unread: Course registration opens soon/ })).toBeVisible();
  await preview.getByRole('button', { name: 'Mark all as read' }).click();
  await expect.element(preview.getByRole('link', { name: /Unread: Course registration opens soon/ })).not.toBeInTheDocument();
  await expect.element(preview.getByRole('link', { name: /Course registration opens soon/ })).toBeVisible();
  await expect.element(page.getByRole('button', { name: 'Notifications', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect.element(page.getByText('No matching notifications.', { exact: true })).toBeVisible();
});
