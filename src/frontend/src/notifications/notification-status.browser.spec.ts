import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { LANG_STORAGE_KEY } from '../locale.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { NOTIFICATION_MESSAGES } from './messages.js';
import NotificationPreview from './NotificationPreview.vue';
import NotificationsView from './NotificationsView.vue';
import { list, TERM } from './testing/fixtures.js';

beforeEach(() => localStorage.setItem(LANG_STORAGE_KEY, 'en'));

afterEach(() => {
  localStorage.removeItem(LANG_STORAGE_KEY);
});

it('announces the bell preview loading in a status region exposed before the popover opens', async () => {
  let answer!: (response: Response) => void;
  const recent = new Promise<Response>((resolve) => { answer = resolve; });
  mockApi({ 'GET /notifications': () => recent });
  const { pinia, router } = await setup('/dashboard');
  mount(NotificationPreview, { attachTo: document.body, props: { mobile: true }, global: { plugins: [pinia, router] } });
  const region = page.getByRole('status').first();
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  const initial = region.element();
  expect(initial.textContent).toBe('');

  await page.getByRole('button', { name: 'Notifications' }).click();
  await expect.element(region).toHaveTextContent('Loading notifications…');
  expect(region.element()).toBe(initial);
  answer(Response.json(list([])));
  await expect.element(page.getByText('No notifications yet')).toBeVisible();
  expect(initial.textContent).toBe('');
});

it('announces an empty inbox filter in the status region already exposed on the page', async () => {
  mockApi({ 'GET /notifications': list([TERM]), 'GET /notifications/unread-count': { unread: 0 } });
  const { pinia, router } = await setup('/notifications');
  mount(NotificationsView, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.element(page.getByRole('article')).toBeVisible();
  const region = page.getByRole('status').first();
  const initial = region.element();
  expect(initial.textContent).toBe('');

  await page.getByRole('button', { name: 'Unread', exact: true }).click();
  await expect.element(region).toHaveTextContent(NOTIFICATION_MESSAGES.en.filterEmpty);
  expect(region.element()).toBe(initial);
});
