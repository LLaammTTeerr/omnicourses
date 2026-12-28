import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { createMemoryHistory, type Router } from 'vue-router';
import { CHECKED_ANSWER, CONSENTED, NOT_CONSENTED } from './advisor/testing/fixtures.js';
import { EVERY_GRANT, NO_GRANTS } from './admin/testing/fixtures.js';
import App from './App.vue';
import { degreeAudit } from './audit/testing/fixtures.js';
import { SESSION_STORAGE_KEY, useAuth } from './auth/store.js';
import { authResult, session, user } from './auth/testing/fixtures.js';
import { CURRICULUM, PLAN_ID, plan, report } from './plans/testing/fixtures.js';
import { SKELETON_DELAY_MS } from './components/load-swap.js';
import { createAppRouter } from './router.js';
import { useSearch } from './search/store.js';
import { useSidebar } from './shell/sidebar.js';
import { useToast } from './shell/toast.js';
import { mockApi } from './testing/fetch.js';
import { HEALTHY } from './testing/health.js';
import { NOT_STARTED } from './onboarding/api.js';
import { setup } from './testing/signed-in.js';

let wrapper: VueWrapper | undefined;

async function render(path: string, signedIn: boolean, routes: Record<string, unknown> = {}, options?: Pick<NonNullable<Parameters<typeof setup>[1]>, 'onboarded'>) {
  mockApi({
    'GET /health': HEALTHY,
    'GET /guides': { guides: [] },
    'GET /auth/sessions': [session({ current: true })],
    'GET /users/me/transcript': { rows: [] },
    'GET /admin/grants': NO_GRANTS,
    'GET /notifications/unread-count': { unread: 0 },
    ...routes,
  });
  const { pinia, router } = await setup(path, { signedIn, ...options });
  wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, router };
}

function skipTarget(w: VueWrapper): HTMLElement {
  const href = w.get('a.skip').attributes('href')!;
  const target = document.getElementById(href.slice(1))!;
  expect(target.tabIndex).toBe(-1);
  return target;
}

describe('App shell', () => {
  it('frames the guides with the public header for a visitor and the sidebar for a student (ADR 0010)', async () => {
    const visitor = await render('/guides', false);
    expect(visitor.w.find('.pub-head').exists()).toBe(true);
    expect(visitor.w.find('.side').exists()).toBe(false);
    visitor.w.unmount();

    const student = await render('/guides', true);
    expect(student.w.find('.pub-head').exists()).toBe(false);
    expect(student.w.find('.pub-foot').exists()).toBe(false);
    expect(student.w.find('.tabbar').exists()).toBe(true);
    expect(student.w.findAll('.side .nav a').map((a) => a.text())).toEqual(['Tổng quan', 'Lịch', 'Xét tốt nghiệp', 'Bảng điểm', 'Chương trình', 'Lộ trình', 'Tạo lộ trình', 'Trợ lý học vụ', 'Hướng dẫn']);
    expect(student.w.get('.side .nav a[href="/guides"]').attributes('aria-current')).toBe('page');
    expect(student.w.get('.side .me').text()).toContain('Sinh viên thử');
  });

  it.each([
    ['/plans/generate', 'Tạo lộ trình', 'Thêm', ['Tạo lộ trình']],
    ['/plans', 'Lộ trình', 'Lộ trình', []],
    ['/plans/all', 'Lộ trình', 'Lộ trình', []],
    [`/plans/${PLAN_ID}`, 'Lộ trình', 'Lộ trình', []],
  ])('selects one destination in the sidebar and phone navigation on %s', async (path, sidebar, tab, sheet) => {
    const { w, router } = await render(path, true, {
      'GET /plans': () => new Promise<Response>(() => {}),
      [`GET /plans/${PLAN_ID}`]: plan(),
      [`GET /plans/${PLAN_ID}/issues`]: report(),
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/audit': degreeAudit({ terms: [] }),
    });
    expect(router.currentRoute.value.path).toBe(path);
    await w.get('[data-test="more"]').trigger('click');

    const selected = (area: string) =>
      w.get(area).findAll('[aria-current="page"], .router-link-active').map((entry) => entry.text());
    expect.soft(selected('.side .nav')).toEqual([sidebar]);
    expect.soft(selected('.tabbar')).toEqual([tab]);
    expect.soft(selected('#more-sheet .more-list')).toEqual(sheet);
  });

  it('lists Administration in the sidebar only for a user who holds a grant, as the API says (ADR 0011)', async () => {
    const holder = await render('/guides', true, { 'GET /admin/grants': EVERY_GRANT });
    expect(holder.w.findAll('.side .nav a').map((a) => a.text())).toEqual(['Tổng quan', 'Lịch', 'Xét tốt nghiệp', 'Bảng điểm', 'Chương trình', 'Lộ trình', 'Tạo lộ trình', 'Trợ lý học vụ', 'Hướng dẫn', 'Quản trị']);
    expect(holder.w.get('[data-test="nav-admin"]').attributes('href')).toBe('/admin');
    holder.w.unmount();

    vi.spyOn(console, 'error').mockImplementation(() => {});
    const unknown = await render('/guides', true, { 'GET /admin/grants': () => new Response(null, { status: 503 }) });
    expect(unknown.w.find('[data-test="nav-admin"]').exists()).toBe(false);
    expect(unknown.w.findAll('.side .nav a')).toHaveLength(9);
  });

  it('frames the privacy notice with the public header for a visitor, and links it from the footer', async () => {
    const { w } = await render('/privacy', false);
    expect(w.find('.pub-head').exists()).toBe(true);
    expect(w.get('#main h1').text()).toBe('Quyền riêng tư');
    expect(w.get('.pub-foot a[href="/privacy"]').text()).toBe('Quyền riêng tư');
  });

  it('has one main landmark on the onboarding page, the shell’s, for the skip link', async () => {
    mockApi({ 'GET /health': HEALTHY, 'GET /programs': { programs: [] }, 'GET /admin/grants': NO_GRANTS, 'GET /notifications/unread-count': { unread: 0 } });
    const { pinia, router } = await setup('/onboarding', { onboarded: NOT_STARTED });
    wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body });
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('onboarding');
    expect(wrapper.findAll('main')).toHaveLength(1);
    expect(document.querySelectorAll('#main')).toHaveLength(1);
  });

  it.each(['/sign-in', '/sign-up'])('skips the page tools and brand on %s, to its heading and form (A11Y-01b, #119)', async (path) => {
    const { w } = await render(path, false);
    const target = skipTarget(w);
    expect(target.contains(document.querySelector('#main h1'))).toBe(true);
    expect(target.contains(document.querySelector('#main .btn.ghost'))).toBe(false);
    expect(target.contains(document.querySelector('#main .brand'))).toBe(false);
  });

  it('skips the onboarding tools and brand, to its question (A11Y-01b, #119)', async () => {
    mockApi({ 'GET /health': HEALTHY, 'GET /programs': { programs: [] }, 'GET /admin/grants': NO_GRANTS, 'GET /notifications/unread-count': { unread: 0 } });
    const { pinia, router } = await setup('/onboarding', { onboarded: NOT_STARTED });
    wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body });
    await flushPromises();
    const target = skipTarget(wrapper);
    expect(target.contains(document.querySelector('#main h1'))).toBe(true);
    expect(target.contains(document.querySelector('[data-test="later"]'))).toBe(false);
  });

  it('shows sign-in without any header', async () => {
    const { w } = await render('/sign-in', false);
    expect(w.find('.pub-head').exists()).toBe(false);
    expect(w.find('.side').exists()).toBe(false);
    expect(w.find('.pub-foot').exists()).toBe(false);
    expect(w.get('#main h1').text()).toBe('Đăng nhập');
  });

  it('offers a visitor sign-in and sign-up, and a student the app', async () => {
    const visitor = await render('/', false);
    expect(visitor.w.get('.pub-head').text()).toContain('Đăng nhập');
    expect(visitor.w.get('.pub-head').text()).toContain('Tạo tài khoản');
    visitor.w.unmount();
    const student = await render('/', true);
    expect(student.w.get('.pub-head a.primary').attributes('href')).toBe('/dashboard');
  });

  it('sends the student to sign in, and back, when the session ends on a private page', async () => {
    const { router } = await render('/settings', true);
    useAuth().clear();
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('sign-in');
    expect(router.currentRoute.value.query.redirect).toBe('/settings');
    expect(useToast().message).toBe('Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.');
  });

  it('preserves the requested private page when onboarding lookup expires the session', async () => {
    const { router } = await render('/advisor', true, {
      'GET /advisor/consent': NOT_CONSENTED,
      'GET /users/me/onboarding': () => new Response(null, { status: 401 }),
    }, { onboarded: null });
    const requested = '/explorer?course=ZZ101';

    await router.push(requested);
    await flushPromises();

    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('sign-in'));
    expect(router.currentRoute.value.query.redirect).toBe(requested);
    expect(useToast().message).toBe('Phiên đăng nhập đã kết thúc. Hãy đăng nhập lại.');
  });

  it('narrows the sidebar with [ unless the student is typing', async () => {
    const { w } = await render('/settings', true);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '[', bubbles: true }));
    await nextTick();
    expect(useSidebar().mini).toBe(true);
    expect(w.get('.frame').classes()).toContain('side-mini');
    w.get('.collapse-toggle').element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await nextTick();
    expect(useSidebar().mini).toBe(false);

    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '[', bubbles: true }));
    input.remove();
    expect(useSidebar().mini).toBe(false);
  });

  const pressCtrlK = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true }));

  it('opens search with Ctrl+K for a student only, with Administration only for a user who holds a grant', async () => {
    const visitor = await render('/guides', false);
    pressCtrlK();
    expect(useSearch().open).toBe(false);
    expect(visitor.w.find('.search-dialog').exists()).toBe(false);
    visitor.w.unmount();

    const screensFor = async (grants: unknown): Promise<string[]> => {
      const { w } = await render('/guides', true, { 'GET /admin/grants': grants, 'GET /programs/APCS/curricula/2024': CURRICULUM, 'GET /programs/APCS/curricula/2024/standing': { courses: [] } });
      pressCtrlK();
      await vi.waitFor(() => expect(w.find('.search-dialog[open] [role="option"]').exists()).toBe(true));
      const names = w.findAll('.search-dialog [role="option"]').map((row) => row.text());
      w.unmount();
      return names;
    };
    const student = await screensFor(NO_GRANTS);
    expect(student).toContain('Tổng quan');
    expect(student).not.toContain('Quản trị');
    expect(await screensFor(EVERY_GRANT)).toEqual([...student, 'Quản trị']);
  });

  it('switches the theme from the sidebar, naming the theme it switches to', async () => {
    const { w } = await render('/settings', true);
    const button = w.get('.side .theme-btn');
    const before = document.documentElement.dataset.theme;
    const label = button.text();
    expect(label).toBe(before === 'dark' ? 'Giao diện sáng' : 'Giao diện tối');
    await button.trigger('click');
    expect(document.documentElement.dataset.theme).toBe(before === 'dark' ? 'light' : 'dark');
    expect(button.text()).not.toBe(label);
  });

  it('keeps Advisor conversations across navigating away and back, and clears them if signed out while away (UC-08)', async () => {
    const { w, router } = await render('/advisor', true, {
      'GET /advisor/consent': CONSENTED,
      'POST /advisor/ask': () => Response.json(CHECKED_ANSWER),
    });
    await w.get('[data-test="question"]').setValue('First kept question');
    await w.get('form').trigger('submit');
    await flushPromises();
    await w.get('[data-test="question"]').setValue('Kept draft');
    await w.get('[data-test="new-conversation"]').trigger('click');
    await w.get('[data-test="question"]').setValue('Second kept question');
    await w.get('form').trigger('submit');
    await flushPromises();

    await router.push('/guides');
    await flushPromises();
    expect(router.currentRoute.value.path).toBe('/guides');
    await router.push('/advisor');
    await flushPromises();

    const list = w.findAll('[data-test="conversation"]');
    expect(list.map((button) => button.text())).toEqual(['First kept question', 'Second kept question']);
    await list[0]!.trigger('click');
    expect(w.get('[data-test="turn"]').text()).toContain('First kept question');
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('Kept draft');

    await router.push('/guides');
    await flushPromises();
    const auth = useAuth();
    auth.clear();
    await flushPromises();
    auth.token = 'zz-token';
    auth.user = user();
    await router.push('/advisor');
    await flushPromises();

    expect(w.findAll('[data-test="conversation"]')).toHaveLength(0);
    expect(w.findAll('[data-test="turn"]')).toHaveLength(0);
    expect((w.get('[data-test="question"]').element as HTMLTextAreaElement).value).toBe('');
  });
});

describe('the frame of the first page while it loads', () => {
  const STILL_LOADING = '/zz-still-loading';
  const unanswered = () => new Promise<Response>(() => {});

  function open(path: string, refresh: () => Promise<Response>): Router {
    mockApi({
      'POST /auth/refresh': refresh,
      'GET /guides': { guides: [] },
      'GET /admin/grants': NO_GRANTS,
      'GET /notifications/unread-count': { unread: 0 },
    });
    const pinia = createPinia();
    setActivePinia(pinia);
    const router = createAppRouter(createMemoryHistory());
    router.addRoute({ path: STILL_LOADING, component: () => new Promise<never>(() => {}), meta: { layout: 'auto' } });
    wrapper = mount(App, { global: { plugins: [pinia, router] }, attachTo: document.body });
    void router.push(path);
    return router;
  }

  it("frames a student's page with the app's sidebar and tab bar while the saved session is restored, so the frame stays when the page arrives", async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    open('/dashboard', unanswered);
    await flushPromises();

    expect(wrapper!.find('.side').exists()).toBe(true);
    expect(wrapper!.find('.tabbar').exists()).toBe(true);
    expect(wrapper!.find('.pub-head').exists()).toBe(false);
  });

  it("shows the shape of a page, and no loading sentence, while a student's page is on its way", async () => {
    vi.useFakeTimers();
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
      open('/dashboard', unanswered);
      await flushPromises();

      const main = wrapper!.get('main');
      expect(main.find('[data-test="route-skeleton"]').classes()).toContain('waiting');
      await vi.advanceTimersByTimeAsync(SKELETON_DELAY_MS);

      expect(main.find('[data-test="route-skeleton"]').classes()).not.toContain('waiting');
      expect(main.get('[role="status"]').classes()).toContain('sr-only');
      expect(main.get('[role="status"]').text()).toBe('Đang tải trang…');
      const seen = [...main.element.querySelectorAll('*')].filter((el) => !el.closest('.sr-only') && !el.children.length && el.textContent?.trim());
      expect(seen).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no page shape to a visitor, whose pages have another frame', async () => {
    open(STILL_LOADING, unanswered);
    await flushPromises();

    expect(wrapper!.find('[data-test="route-skeleton"]').exists()).toBe(false);
  });

  it('frames a page that follows the session with the app layout while a saved session is restored, and keeps it once the session is back', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-old');
    let restore: (answer: Response) => void = () => {};
    const router = open('/guides', () => new Promise<Response>((resolve) => (restore = resolve)));
    await flushPromises();
    expect(wrapper!.find('.side').exists()).toBe(true);

    restore(Response.json(authResult()));
    await flushPromises();

    expect(router.currentRoute.value.path).toBe('/guides');
    expect(wrapper!.find('.side').exists()).toBe(true);
    expect(wrapper!.find('.pub-head').exists()).toBe(false);
  });

  it('frames a page that follows the session with the public header while it loads for a visitor with no saved session', async () => {
    open(STILL_LOADING, unanswered);
    await flushPromises();

    expect(wrapper!.find('.pub-head').exists()).toBe(true);
    expect(wrapper!.find('.side').exists()).toBe(false);
  });
});

describe('the notification bell (F10)', () => {
  it('is the only notifications entry in the sidebar, with the unread count spoken as a count', async () => {
    const { w } = await render('/guides', true, { 'GET /notifications/unread-count': { unread: 3 } });
    expect(w.find('.side .nav a[href="/notifications"]').exists()).toBe(false);
    const entry = w.get('.side [data-test="bell"]');
    expect(entry.text()).toContain('Thông báo');
    expect(entry.get('[data-test="unread-badge"]').text()).toBe('33 chưa đọc');
    expect(entry.get('.badge [aria-hidden="true"]').text()).toBe('3');
  });

  it('shows no badge when nothing is unread, and caps a large count', async () => {
    const none = await render('/guides', true);
    expect(none.w.find('[data-test="unread-badge"]').exists()).toBe(false);
    none.w.unmount();
    const many = await render('/guides', true, { 'GET /notifications/unread-count': { unread: 150 } });
    expect(many.w.get('.badge [aria-hidden="true"]').text()).toBe('99+');
  });
});
