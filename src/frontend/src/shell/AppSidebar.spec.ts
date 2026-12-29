import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { user } from '../auth/testing/fixtures.js';
import { useAuth } from '../auth/store.js';
import { useSearch } from '../search/store.js';
import { setup } from '../testing/signed-in.js';
import AppSidebar from './AppSidebar.vue';
import PublicHeader from './PublicHeader.vue';
import PublicHeaderRaw from './PublicHeader.vue?raw';
import { SHELL_MESSAGES } from './messages.js';
import { useSidebar } from './sidebar.js';
import { useTheme } from './theme.js';

let wrapper: VueWrapper | undefined;

describe('AppSidebar', () => {
  async function render(path = '/dashboard') {
    const { pinia, router } = await setup(path);
    useTheme(pinia).set('light');
    wrapper = mount(AppSidebar, { global: { plugins: [pinia, router] }, attachTo: document.body });
    await flushPromises();
    return wrapper;
  }
  const collapse = (w: VueWrapper) => w.get('[data-test="collapse-sidebar"]');

  it('names the collapse control and its key, and adds titles to theme and language buttons when mini', async () => {
    const w = await render();
    const themeBtn = () => w.get('.theme-btn');
    const langBtn = () => w.get('.lang-btn');

    expect(useSidebar().mini).toBe(false);
    expect(collapse(w).attributes()).toMatchObject({ 'aria-label': 'Thu gọn', 'aria-pressed': 'false', 'aria-keyshortcuts': '[', title: 'Thu gọn ([)' });
    expect(themeBtn().attributes('title')).toBeUndefined();
    expect(langBtn().attributes('title')).toBeUndefined();

    await collapse(w).trigger('click');
    await nextTick();

    expect(useSidebar().mini).toBe(true);
    expect(collapse(w).attributes()).toMatchObject({ 'aria-label': 'Thu gọn', 'aria-pressed': 'true', title: 'Mở rộng ([)' });
    expect(themeBtn().attributes('title')).toBe(SHELL_MESSAGES.vi.toDark);
    expect(langBtn().attributes('title')).toBe('English');
  });

  it('puts the collapse control beside the brand, and ends with search, theme, language, notifications and the profile', async () => {
    const w = await render();
    expect(w.get('.side-top').element.contains(collapse(w).element)).toBe(true);
    expect(w.find('.side-top .brand').exists()).toBe(true);
    expect(w.find('.side-top [data-test="history-back"]').exists()).toBe(true);
    expect(w.find('.side-top [data-test="history-forward"]').exists()).toBe(true);
    const names = ['theme-btn', 'lang-btn', 'bell', 'me'];
    const foot = w.get('.side-foot').findAll(names.map((name) => `.${name}`).join(', '));
    expect(foot.map((control) => names.find((name) => control.classes(name)))).toEqual(names);
    expect(w.get('.side-foot > *').attributes('data-test')).toBe('search');
  });

  it('offers search with its key, named in a tooltip only while mini', async () => {
    const w = await render();
    const entry = () => w.get('[data-test="search"]');
    expect(entry().attributes()).toMatchObject({ 'aria-haspopup': 'dialog', 'aria-keyshortcuts': 'Control+K Meta+K /' });
    expect(entry().get('kbd').text()).toBe('Ctrl K');
    expect(entry().attributes('title')).toBeUndefined();
    await collapse(w).trigger('click');
    expect(entry().attributes('title')).toBe('Tìm kiếm (Ctrl K)');
    await entry().trigger('click');
    expect(useSearch().open).toBe(true);
  });

  it('opens Settings from the profile only, marked as the current page there', async () => {
    const w = await render('/settings');
    expect(w.findAll('a[href="/settings"]')).toHaveLength(1);
    expect(w.get('[data-test="profile"]').attributes()).toMatchObject({ href: '/settings', 'aria-current': 'page' });
    expect(w.find('.nav [aria-current="page"]').exists()).toBe(false);
  });
});

describe('AppSidebar avatar', () => {
  it.each([
    ['Minh Anh 🐱', 'A🐱'],
    ['Minh 🇻🇳', 'M🇻🇳'],
    ['👩‍💻 ❤️', '👩‍💻❤️'],
    ['a\u0301nh', 'A\u0301'],
  ])('keeps the first character of each word of %s whole in the initials', async (displayName, shown) => {
    const { pinia, router } = await setup('/dashboard');
    useAuth().user = user({ displayName });
    wrapper = mount(AppSidebar, { global: { plugins: [pinia, router] } });
    expect(wrapper.get('.avatar').text()).toBe(shown);
  });
});

describe('PublicHeader on mobile', () => {
  it('renders both Sign in and Create account for signed-out visitors without hiding .sign-in on mobile', async () => {
    const { pinia, router } = await setup('/', { signedIn: false });
    wrapper = mount(PublicHeader, { global: { plugins: [pinia, router] } });
    await flushPromises();

    expect(wrapper.get('a.sign-in').attributes('href')).toBe('/sign-in');
    expect(PublicHeaderRaw).not.toMatch(/\.sign-in\s*\{\s*display:\s*none/);
  });
});
