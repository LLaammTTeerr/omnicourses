import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Router } from 'vue-router';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { useOnboarding } from '../onboarding/store.js';
import { user } from '../auth/testing/fixtures.js';
import { callsOf, mockApi, pathOf, status } from '../testing/fetch.js';
import { warmRoutes } from '../testing/routes.js';
import { setup } from '../testing/signed-in.js';
import SearchDialog from './SearchDialog.vue';
import { useSearch } from './store.js';
import { SCREENS, SEARCH_CURRICULUM, SEARCH_ROUTES } from './testing/fixtures.js';

let router: Router;
let fetch: ReturnType<typeof mockApi>;

async function render(routes: Record<string, unknown> = {}): Promise<VueWrapper> {
  fetch = mockApi({ ...SEARCH_ROUTES, ...routes });
  const app = await setup('/privacy');
  router = app.router;
  return mount(SearchDialog, { props: { screens: SCREENS }, global: { plugins: [app.pinia, router] }, attachTo: document.body });
}

async function show(): Promise<void> {
  useSearch().show();
  await flushPromises();
}

async function hide(): Promise<void> {
  useSearch().hide();
  await flushPromises();
}

const input = (w: VueWrapper) => w.get('[data-test="search-input"]');
async function type(w: VueWrapper, query: string): Promise<void> {
  await input(w).setValue(query);
  await flushPromises();
}
const press = (w: VueWrapper, key: string, init: KeyboardEventInit = {}) => input(w).trigger('keydown', { key, ...init });
const rows = (w: VueWrapper) => w.findAll('[role="option"]').map((row) => row.attributes('data-test'));
function active(w: VueWrapper): string | undefined {
  const selected = w.findAll('[role="option"][aria-selected="true"]');
  expect(selected.map((row) => row.attributes('id'))).toEqual([input(w).attributes('aria-activedescendant')]);
  return selected[0]!.attributes('data-test');
}
const requested = () => callsOf(fetch, 'GET').map(pathOf);

beforeAll(() => warmRoutes('dashboard', 'calendar', 'guides', { name: 'guide', params: { id: 'zz-reset' } }, 'explorer'));

describe('SearchDialog', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));

  it('asks for no list before it opens, and keeps the lists for the next time', async () => {
    const w = await render();
    await flushPromises();
    expect(requested()).toEqual([]);

    await show();
    await hide();
    await show();
    expect(requested().filter((path) => path === '/guides')).toHaveLength(1);
    expect(requested().filter((path) => path === '/programs/APCS/curricula/2024')).toHaveLength(1);
    await type(w, 'zz101');
    expect(rows(w)).toEqual(['course-ZZ101']);
  });

  it('reads the state of the courses again each time it opens, and the curriculum again when the cohort changed', async () => {
    let transcriptStatus: string | null = null;
    const w = await render({
      'GET /programs/APCS/curricula/2024/standing': () => Response.json({ courses: [{ code: 'ZZ101', transcriptStatus, readiness: null, missingPrerequisites: [] }] }),
      'GET /programs/APCS/curricula/2025': { ...SEARCH_CURRICULUM, requirementGroups: [] },
      'GET /programs/APCS/curricula/2025/standing': { courses: [] },
    });
    await show();
    await type(w, 'zz101');
    expect(w.get('[data-test="course-ZZ101"]').text()).not.toContain('Đã đạt');

    await hide();
    transcriptStatus = 'passed';
    await show();
    await type(w, 'zz101');
    expect(w.get('[data-test="course-ZZ101"]').text()).toContain('Đã đạt');

    await hide();
    useOnboarding().seed(user().id, onboarding({ cohort: 2025 }));
    await show();
    await type(w, 'zz101');
    expect(rows(w)).toEqual([]);
  });

  it('moves with the arrows, round the ends, and opens with Enter', async () => {
    const w = await render();
    await show();
    expect(active(w)).toBe('screen-dashboard');
    await press(w, 'ArrowUp');
    expect(active(w)).toBe('screen-guides');
    await press(w, 'ArrowDown');
    await press(w, 'ArrowDown');
    expect(active(w)).toBe('screen-calendar');
    await type(w, 'huong');
    expect(active(w)).toBe('screen-guides');

    await press(w, 'Enter');
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('guides'));
    expect(useSearch().open).toBe(false);
  });

  it('leaves Enter and the arrows to a Vietnamese keyboard that is still composing a word', async () => {
    const w = await render();
    await show();
    await press(w, 'ArrowDown', { isComposing: true });
    expect(active(w)).toBe('screen-dashboard');
    await press(w, 'Enter', { isComposing: true });
    expect(useSearch().open).toBe(true);
  });

  it('opens the curriculum on a course, by its name without accents', async () => {
    const w = await render({ 'GET /programs': { programs: [] } });
    await show();
    await type(w, 'giai tich');
    const row = w.get('[data-test="course-ZZ101"]');
    expect(row.get('.code').classes()).toContain('g-core');
    expect(row.text()).toContain('Đã đạt');
    await row.trigger('click');
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ101'));
  });

  it('leads to a course again when the address already names it', async () => {
    const w = await render({ 'GET /programs': { programs: [] } });
    await router.push('/explorer?course=ZZ101');
    const visited: string[] = [];
    router.afterEach((to) => void visited.push(to.fullPath));
    await show();
    await type(w, 'zz101');
    await press(w, 'Enter');
    await vi.waitFor(() => expect(visited).toEqual(['/explorer', '/explorer?course=ZZ101']));
  });

  it('opens a guide, and lists what was opened last before anything is typed', async () => {
    const w = await render();
    await show();
    await type(w, 'mat khau');
    await press(w, 'Enter');
    await vi.waitFor(() => expect(router.currentRoute.value.fullPath).toBe('/guides/zz-reset'));

    await show();
    expect((input(w).element as HTMLInputElement).value).toBe('');
    expect(rows(w)[0]).toBe('guide-zz-reset');
    expect(w.get('[data-test="search-recent"]').text()).toContain('Mở gần đây');
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('zz-reset');
  });

  it('says how many more there are than it shows', async () => {
    const w = await render();
    await show();
    await type(w, 'thu');
    expect(rows(w)).toEqual(['course-YY200', 'course-YY201', 'course-YY202', 'course-YY203', 'course-YY204', 'guide-zz-reset', 'guide-zz-fees']);
    expect(w.get('[data-test="search-rest"]').text()).toBe('còn 4');
    expect(w.findAll('[role="status"]').at(-1)!.text()).toBe('11 kết quả');
  });

  it('says one plain thing when nothing matches', async () => {
    const w = await render();
    await show();
    await type(w, 'zz không có');
    expect(w.get('.search-results').text()).toBe('Không tìm thấy.');
    expect(input(w).attributes('aria-expanded')).toBe('false');
    expect(input(w).attributes('aria-activedescendant')).toBeUndefined();
    await press(w, 'Enter');
    expect(useSearch().open).toBe(true);
  });

  it('shows a waiting row while a list loads, and not that nothing matches', async () => {
    const w = await render({ 'GET /guides': () => new Promise<Response>(() => {}) });
    await show();
    await type(w, 'zz không có');
    expect(w.get('[data-test="search-guides"]').find('.sk').exists()).toBe(true);
    expect(w.text()).not.toContain('Không tìm thấy.');
  });

  it('keeps working on the screens when the lists fail, says so, and tries again', async () => {
    let down = true;
    const w = await render({
      'GET /guides': () => (down ? status(500)() : Response.json(SEARCH_ROUTES['GET /guides'])),
      'GET /programs/APCS/curricula/2024': () => (down ? status(500)() : Response.json(SEARCH_CURRICULUM)),
    });
    await show();
    expect(w.find('[role="alert"]').exists()).toBe(false);
    await type(w, 'tong quan');
    expect(rows(w)).toEqual(['screen-dashboard']);
    expect(w.get('[role="alert"]').text()).toContain('Không tải được môn học và hướng dẫn.');

    await type(w, 'zz101');
    expect(w.text()).not.toContain('Không tìm thấy.');
    down = false;
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(rows(w)).toEqual(['course-ZZ101']);
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it('still finds the courses when only their state fails', async () => {
    const w = await render({ 'GET /programs/APCS/curricula/2024/standing': status(500) });
    await show();
    await type(w, 'zz101');
    expect(rows(w)).toEqual(['course-ZZ101']);
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it('treats a cohort with no curriculum yet as no courses, not as a failure', async () => {
    const w = await render({ 'GET /programs/APCS/curricula/2024': status(404) });
    await show();
    await type(w, 'zz101');
    expect(w.get('.search-results').text()).toBe('Không tìm thấy.');
  });

  it('closes on its own shortcut and on the close button', async () => {
    const w = await render();
    await show();
    await press(w, 'k', { ctrlKey: true });
    expect(useSearch().open).toBe(false);
    await show();
    await w.get('button[aria-label="Đóng"]').trigger('click');
    expect(useSearch().open).toBe(false);
  });
});
