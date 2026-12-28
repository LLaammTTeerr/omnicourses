import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import App from '../App.vue';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import { useLocale } from '../locale.js';
import '../styles.css';
import { mockApi, status } from '../testing/fetch.js';
import { axeFindings } from '../testing/axe.js';
import { setup } from '../testing/signed-in.js';
import { NOTIFICATION_MESSAGES } from './messages.js';
import { useUnread } from './store.js';
import { list, SOON, TRANSCRIPT } from './testing/fixtures.js';

const PHONE = 360;
const DESKTOP = 1280;
const HEIGHT = 780;

it.each([PHONE, DESKTOP])('opens recent notifications from the bell at %i px', async (width) => {
  const fetch = mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications': list(),
    'GET /notifications/unread-count': { unread: 2 },
  });
  await page.viewport(width, HEIGHT);
  const { pinia, router } = await setup('/notifications');
  useLocale().set('en');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  const bell = page.getByRole('button', { name: width === PHONE ? 'Notifications, 2 unread' : 'Notifications 2 unread', exact: true });
  await expect.element(bell).toBeVisible();
  expect(await axeFindings(['label-content-name-mismatch'])).toEqual([]);
  expect(fetch.mock.calls.some(([url]) => String(url).endsWith('limit=5'))).toBe(false);
  const trigger = bell.element() as HTMLButtonElement;
  trigger.focus();
  await userEvent.keyboard('{Enter}');
  const preview = page.getByRole('dialog', { name: 'Recent notifications' });
  const recentLink = preview.getByRole('link', { name: /Reminder: course registration/ });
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

it.each(['plain', 'Ctrl'] as const)('marks a registration notification read after a %s click in the bell', async (click) => {
  const opensInNewTab = click === 'Ctrl';
  const item = { ...SOON, kind: 'registration_open' as const };
  const routeAtRefresh: Array<string | symbol | undefined> = [];
  let openWhenNavigating: boolean | undefined;
  let marked = false;
  const fetch = mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications': list([item]),
    'GET /academic-calendar': { program: null, events: [] },
    'GET /notifications/unread-count': () => {
      if (marked) routeAtRefresh.push(router.currentRoute.value.name);
      return Response.json({ unread: marked ? 0 : 1 });
    },
    [`POST /notifications/${item.id}/read`]: () => {
      marked = true;
      return Response.json({ ...item, readAt: item.createdAt });
    },
  });
  await page.viewport(DESKTOP, HEIGHT);
  const { pinia, router } = await setup('/notifications');
  router.beforeEach((to) => {
    if (to.name === 'calendar') openWhenNavigating = document.querySelector('.notification-preview:popover-open') !== null;
  });
  useLocale().set('en');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });

  await page.getByRole('button', { name: 'Notifications 1 unread', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Recent notifications' });
  const link = preview.getByRole('link', { name: /First day of course registration/ });
  await expect.element(link).toBeVisible();
  if (opensInNewTab) {
    const anchor = link.element();
    let preventedByPreview: boolean | undefined;
    anchor.addEventListener('click', (event) => {
      preventedByPreview = event.defaultPrevented;
      event.preventDefault();
    }, { once: true });
    anchor.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    expect(preventedByPreview).toBe(false);
  } else {
    await link.click();
  }

  const readCalls = () => fetch.mock.calls.filter(([url, init]) => String(url).endsWith(`/notifications/${item.id}/read`) && init?.method === 'POST');
  await expect.poll(() => readCalls().length).toBe(1);
  await expect.element(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
  await flushPromises();
  await expect.poll(() => routeAtRefresh).toContain('notifications');
  await expect.poll(() => router.currentRoute.value.name).toBe(opensInNewTab ? 'notifications' : 'calendar');
  if (opensInNewTab) {
    await expect.element(preview).toBeVisible();
  } else {
    expect(openWhenNavigating).toBe(false);
    await expect.element(preview).not.toBeInTheDocument();
  }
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
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });

  await page.getByRole('button', { name: 'Unread', exact: true }).click();
  const bell = page.getByRole('button', { name: 'Notifications 1 unread', exact: true });
  const preview = page.getByRole('dialog', { name: 'Recent notifications' });
  await bell.click();
  await expect.element(preview.getByRole('alert')).toHaveTextContent('Notifications could not be loaded.Try again');
  await preview.getByRole('button', { name: 'Try again' }).click();
  await expect.element(preview.getByRole('heading', { name: 'Recent notifications' })).toHaveFocus();
  await expect.element(preview.getByRole('link', { name: /Unread: Reminder: course registration/ })).toBeVisible();
  await preview.getByRole('button', { name: 'Mark all as read' }).click();
  await expect.element(preview.getByRole('link', { name: /Unread: Reminder: course registration/ })).not.toBeInTheDocument();
  await expect.element(preview.getByRole('link', { name: /Reminder: course registration/ })).toBeVisible();
  await expect.element(page.getByRole('button', { name: 'Notifications', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect.element(page.getByText(NOTIFICATION_MESSAGES.en.filterEmpty, { exact: true })).toBeVisible();
});


it('shows recent notifications that arrived while marking everything read', async () => {
  let marked = false;
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications': () => Response.json(list(marked ? [TRANSCRIPT, { ...SOON, readAt: SOON.createdAt }] : [SOON])),
    'GET /notifications/unread-count': { unread: 1 },
    'POST /notifications/read-all': () => {
      marked = true;
      return Response.json({ unread: 1 });
    },
  });
  await page.viewport(DESKTOP, HEIGHT);
  const { pinia, router } = await setup('/notifications');
  useLocale().set('en');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });

  await page.getByRole('button', { name: 'Notifications 1 unread', exact: true }).click();
  const preview = page.getByRole('dialog', { name: 'Recent notifications' });
  await preview.getByRole('button', { name: 'Mark all as read' }).click();

  await expect.element(preview.getByRole('link', { name: /Unread: Your transcript changed/ })).toBeVisible();
  await expect.element(preview.getByRole('link', { name: /Unread: Reminder: course registration/ })).not.toBeInTheDocument();
  await expect.element(preview.getByRole('link', { name: /Reminder: course registration/ })).toBeVisible();
});


it.each(['navigates away', 'closes the preview'])('cancels a pending preview link when the student %s', async (action) => {
  let respond!: (response: Response) => void;
  const fetch = mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications': list([SOON]),
    'GET /notifications/unread-count': { unread: 1 },
    [`POST /notifications/${SOON.id}/read`]: () => new Promise<Response>((resolve) => (respond = resolve)),
  });
  await page.viewport(DESKTOP, HEIGHT);
  const { pinia, router } = await setup('/notifications');
  useLocale().set('en');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });

  await page.getByRole('button', { name: 'Notifications 1 unread', exact: true }).click();
  await page.getByRole('dialog', { name: 'Recent notifications' }).getByRole('link', { name: /Reminder: course registration/ }).click();
  await expect.poll(() => fetch.mock.calls.some(([url]) => String(url).endsWith('/read'))).toBe(true);
  if (action === 'navigates away') await router.push('/privacy');
  else await userEvent.keyboard('{Escape}');
  await expect.element(page.getByRole('dialog', { name: 'Recent notifications' })).not.toBeInTheDocument();
  const push = vi.spyOn(router, 'push');

  respond(Response.json({ ...SOON, readAt: SOON.createdAt }));
  const countReads = () => fetch.mock.calls.filter(([url]) => String(url).endsWith('/unread-count')).length;
  const before = countReads();
  await expect.poll(countReads).toBeGreaterThan(before);
  expect(useUnread().isUnread(SOON)).toBe(false);
  await flushPromises();

  expect(push).not.toHaveBeenCalled();
  expect(router.currentRoute.value.name).toBe(action === 'navigates away' ? 'privacy' : 'notifications');
});
