import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { page, server, userEvent } from 'vitest/browser';
import { createMemoryHistory } from 'vue-router';
import { LANG_STORAGE_KEY, type Lang } from '../locale.js';
import { createAppRouter } from '../router.js';
import '../styles.css';
import PublicHeader from './PublicHeader.vue';

const DESKTOP_WIDTH = 1280;
const PHONE_WIDTH = 360;
const LARGE_PHONE_WIDTH = 621;
const WIDEST_WITH_MENU = 720;
const NARROWEST_WITH_LINKS = 721;
const VIEWPORT_HEIGHT = 800;
const ONE_ROW_MAX_PX = 64;
const TAB_SKIPS_LINKS = server.browser === 'webkit';

describe('the header of the public pages', () => {
  let host: HTMLDivElement;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(async () => {
    host.remove();
    localStorage.clear();
    await page.viewport(DESKTOP_WIDTH, VIEWPORT_HEIGHT);
  });

  async function open(width: number, lang: Lang = 'en') {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    await page.viewport(width, VIEWPORT_HEIGHT);
    const router = createAppRouter(createMemoryHistory());
    await router.push('/sign-in');
    mount(PublicHeader, { attachTo: host, global: { plugins: [createPinia(), router] } });
    return router;
  }
  const guides = () => page.getByRole('link', { name: 'Guides', exact: true });
  const menu = () => page.getByRole('button', { name: 'Menu', exact: true });

  it('fits one row on a phone, with the product name, sign-in and a menu', async () => {
    await open(PHONE_WIDTH);
    await expect.element(page.getByText('OmniCourse', { exact: true })).toBeVisible();
    await expect.element(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
    expect(host.querySelector('.pub-head')!.getBoundingClientRect().height).toBeLessThanOrEqual(ONE_ROW_MAX_PX);
    await expect.element(guides()).not.toBeInTheDocument();
  });

  it.each([PHONE_WIDTH, LARGE_PHONE_WIDTH, WIDEST_WITH_MENU, NARROWEST_WITH_LINKS])('fits one row in Vietnamese at %i px', async (width) => {
    await open(width, 'vi');
    const head = host.querySelector('.pub-head')!;
    expect(head.getBoundingClientRect().height).toBeLessThanOrEqual(ONE_ROW_MAX_PX);
    expect(head.scrollWidth).toBeLessThanOrEqual(head.clientWidth);
  });

  it('opens the menu, and closes it on Escape with focus back, on a tap outside and on a new page', async () => {
    const router = await open(PHONE_WIDTH);
    await menu().click();
    await expect.element(menu()).toHaveAttribute('aria-expanded', 'true');
    await expect.element(guides()).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Dark theme' })).toBeVisible();
    await expect.element(page.getByRole('button', { name: 'Tiếng Việt' })).toBeVisible();

    if (TAB_SKIPS_LINKS) (guides().element() as HTMLElement).focus();
    else await userEvent.keyboard('{Tab}');
    await expect.element(guides()).toHaveFocus();

    await userEvent.keyboard('{Escape}');
    await expect.element(guides()).not.toBeInTheDocument();
    await expect.element(menu()).toHaveFocus();

    await menu().click();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await expect.element(menu()).toHaveAttribute('aria-expanded', 'false');

    await menu().click();
    await guides().click();
    await expect.element(menu()).toHaveAttribute('aria-expanded', 'false');
    await expect.poll(() => router.currentRoute.value.path).toBe('/guides');

    await menu().click();
    await guides().click();
    await expect.element(menu()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows every link on a desktop, with no menu button', async () => {
    await open(DESKTOP_WIDTH);
    await expect.element(guides()).toBeVisible();
    await expect.element(page.getByRole('link', { name: 'Create account', exact: true })).toBeVisible();
    await expect.element(menu()).not.toBeInTheDocument();
  });
});
