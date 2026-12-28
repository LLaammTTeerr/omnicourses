import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { createAppRouter } from '../router.js';
import { setup } from '../testing/signed-in.js';
import { listed, NAV, PHONE_MORE, PHONE_TABS, PUBLIC_NAV, useCurrentNav } from './nav.js';

const router = createAppRouter(createMemoryHistory());
const record = (name: string) => router.getRoutes().find((route) => route.name === name);

const CurrentNav = defineComponent({
  setup() {
    const current = useCurrentNav();
    return () => h('i', current.value);
  },
});

describe('navigation', () => {
  it.each([['/audit', 'audit'], ['/grades', 'audit'], ['/plans', 'plans']])('highlights the menu item for %s', async (path, item) => {
    const { pinia, router } = await setup(path);
    expect(mount(CurrentNav, { global: { plugins: [pinia, router] } }).text()).toBe(item);
  });

  it.each(NAV.map((item) => [item.route, item]))('links %s to a page a signed-in student can open', (_name, item) => {
    const route = record(item.route);
    expect(route, `no route named ${item.route}`).toBeDefined();
    expect(route!.meta.auth).not.toBe('guest');
    expect(item.label.vi && item.label.en).toBeTruthy();
  });

  it('lists the pages in route order, and the phone tabs in their own order', () => {
    expect(NAV.map((item) => item.route)).toEqual(['dashboard', 'calendar', 'notifications', 'audit', 'transcript', 'explorer', 'plans', 'plan-generate', 'advisor', 'guides', 'settings', 'admin']);
    expect(PHONE_TABS.map((item) => item.route)).toEqual(['dashboard', 'plans', 'audit', 'explorer']);
    expect(PUBLIC_NAV.map((item) => item.route)).toEqual(['guides']);
  });

  it('gives each page its icon, and leaves Notifications to the bell and Settings to the profile', () => {
    expect(NAV.map(({ route, sidebar, icon }) => ({ route, sidebar, icon }))).toEqual([
      { route: 'dashboard', sidebar: true, icon: 'home' },
      { route: 'calendar', sidebar: true, icon: 'calendar' },
      { route: 'notifications', sidebar: undefined, icon: 'bell' },
      { route: 'audit', sidebar: true, icon: 'audit' },
      { route: 'transcript', sidebar: true, icon: 'file' },
      { route: 'explorer', sidebar: true, icon: 'graph' },
      { route: 'plans', sidebar: true, icon: 'columns' },
      { route: 'plan-generate', sidebar: true, icon: 'flag' },
      { route: 'advisor', sidebar: true, icon: 'chat' },
      { route: 'guides', sidebar: true, icon: 'book' },
      { route: 'settings', sidebar: undefined, icon: 'sliders' },
      { route: 'admin', sidebar: true, icon: 'db' },
    ]);
  });

  it('puts every page on the phone once: four tabs, the rest under More', () => {
    expect(PHONE_TABS).toHaveLength(4);
    const phone = [...PHONE_TABS, ...PHONE_MORE];
    expect(phone.map((item) => item.route).sort()).toEqual(NAV.map((item) => item.route).sort());
  });

  it('lists Administration only for a user who holds a grant (ADR 0011)', () => {
    expect(NAV.filter((item) => item.grant).map((item) => item.route)).toEqual(['admin']);
    expect(listed(NAV, false).map((item) => item.route)).not.toContain('admin');
    expect(listed(NAV, true).map((item) => item.route)).toEqual(NAV.map((item) => item.route));
    expect(listed(PHONE_MORE, false).map((item) => item.route)).toEqual(['calendar', 'notifications', 'transcript', 'plan-generate', 'advisor', 'guides', 'settings']);
    expect(listed(PHONE_MORE, true).at(-1)!.route).toBe('admin');
    expect(record('admin')!.meta.auth).toBe('required');
  });

  it('shows visitors only pages they can read signed out', () => {
    for (const item of PUBLIC_NAV) expect(record(item.route)!.meta.auth).toBeUndefined();
  });
});
