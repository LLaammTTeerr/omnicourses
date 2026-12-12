import { afterEach, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vue';
import indexHtml from '../index.html?raw';
import { HEALTHY } from './testing/health.js';
import { restoreMocksAfterCheckingCalls } from './testing/fetch.js';

const originalUrl = window.location.href;
const originalHistoryState = window.history.state;
let host: HTMLDivElement | null = null;

afterEach(() => {
  if (host) {
    render(null, host);
    host.remove();
  }
  window.history.replaceState(originalHistoryState, '', originalUrl);
  localStorage.clear();
  restoreMocksAfterCheckingCalls();
});

it('boots the app entry and renders the home route inside the app shell', async () => {
  const html = new DOMParser().parseFromString(indexHtml, 'text/html');
  expect(html.querySelector('script[type="module"]')?.getAttribute('src')).toBe('/src/main.ts');
  host = html.querySelector<HTMLDivElement>('div#app');
  expect(host, 'index.html supplies the app mount point').not.toBeNull();
  document.body.append(host!);
  window.history.replaceState(null, '', '/');
  vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(HEALTHY));

  await import('./main.js');

  const banner = page.getByRole('banner');
  await expect.element(banner.getByRole('link', { name: 'OmniCourse', exact: true })).toHaveAttribute('href', '/');
  await expect.element(banner.getByRole('link', { name: 'Hướng dẫn', exact: true })).toHaveAttribute('href', '/guides');
  const main = page.getByRole('main');
  await expect.element(main.getByRole('heading', { level: 1, name: 'Biết chính xác còn thiếu gì để tốt nghiệp.' })).toBeVisible();
  await expect.element(main.getByText('Máy chủ và cơ sở dữ liệu đang hoạt động.')).toBeVisible();

  await banner.getByRole('button', { name: 'English', exact: true }).click();
  await expect.element(banner.getByRole('link', { name: 'Guides', exact: true })).toHaveAttribute('href', '/guides');
  await expect.element(banner.getByRole('button', { name: 'Tiếng Việt', exact: true })).toBeVisible();
});
