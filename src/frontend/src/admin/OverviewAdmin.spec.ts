import { flushPromises, mount } from '@vue/test-utils';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import { calendar } from '../calendar/testing/fixtures.js';
import { mockApi, status } from '../testing/fetch.js';
import { warmRoutes } from '../testing/routes.js';
import { setup } from '../testing/signed-in.js';
import { adminPrograms, BOTH_PROGRAMS, course, CURRICULUM_2025_ID, CURRICULUM_ID, curriculum, ELECTIVE_GROUP, GROUP_ELECTIVE_ID, group, OTHER_PROGRAM_ID, PROGRAM_ID } from './testing/fixtures.js';
import { get, has } from './testing/screen.js';

const FULL_GROUP = group('00000000-0000-4000-8000-000000000a09', 'Đủ', { courses: [course('ZZ101', { prerequisites: [], offeringTerms: [1] })] });
const SAVED = curriculum([FULL_GROUP, { ...ELECTIVE_GROUP, courses: [course('ZZ102', { prerequisites: [] }), course('ZZ103', { prerequisites: [] })] }]);

async function render(routes: Record<string, unknown> = {}) {
  mockApi({
    'GET /admin/grants': BOTH_PROGRAMS,
    'GET /admin/programs': adminPrograms(),
    'GET /programs/ZZPROG/curricula/2024': SAVED,
    'GET /programs/ZZPROG/curricula/2025': status(404, { statusCode: 404, code: 'not_found', message: 'x' }),
    'GET /academic-calendar': calendar([]),
    ...routes,
  });
  const app = await setup('/admin/overview');
  const w = mount(RouterView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return { w, router: app.router };
}

beforeAll(() => warmRoutes('admin-overview', 'admin-curriculum', 'admin-calendar'));

describe('OverviewAdmin: what the data of each program still lacks', () => {
  it('shows per cohort what is missing, and the missing calendar', async () => {
    const { w } = await render();
    const program = w.get('[data-test="overview-program"][data-program="ZZPROG"]');
    const cohort = program.get('[data-cohort="2024"]');
    expect(cohort.findAll('td.num-cell').map((cell) => cell.text())).toEqual(['2', '3']);
    expect(get(cohort, 'overview-prerequisites').text()).toBe('Đủ');
    expect(get(cohort, 'overview-terms').text()).toBe('Thiếu 2');
    expect(program.get('[data-cohort="2025"]').text()).toContain('Chưa có chương trình đào tạo');
    expect(get(program, 'overview-calendar').text()).toContain('Chưa có mốc sắp tới');
    expect(get(w.get('[data-program="ZZEMPTY"]'), 'overview-no-cohorts').text()).toContain('Chương trình này chưa có khóa nào.');
  });

  it('opens the group that lacks data, and keeps the program on the next tab', async () => {
    const { w, router } = await render();
    await w.get('[data-cohort="2024"]').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ program: PROGRAM_ID, cohort: CURRICULUM_ID, group: GROUP_ELECTIVE_ID });
    expect(get(w, 'group-panel').attributes('data-group-id')).toBe(GROUP_ELECTIVE_ID);
    expect(get(w, 'admin-program').text()).toContain('ZZPROG');
    await get(w, 'admin-tab-calendar').trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('admin-calendar');
    expect(get(w, 'admin-program').text()).toContain('ZZPROG');
  });

  it('links each row for the keyboard', async () => {
    const { w } = await render();
    expect(w.findAll('.row-link').map((link) => link.attributes('href'))).toEqual([
      `/admin/curriculum?program=${OTHER_PROGRAM_ID}`,
      `/admin/calendar?program=${OTHER_PROGRAM_ID}`,
      `/admin/curriculum?program=${PROGRAM_ID}&cohort=${CURRICULUM_ID}&group=${GROUP_ELECTIVE_ID}`,
      `/admin/curriculum?program=${PROGRAM_ID}&cohort=${CURRICULUM_2025_ID}`,
      `/admin/calendar?program=${PROGRAM_ID}`,
    ]);
  });

  it('keeps the other rows when one cohort cannot be read, and says so in its row', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'GET /programs/ZZPROG/curricula/2025': status(503) });
    expect(w.get('[data-cohort="2025"]').text()).toContain('Không tải được');
    expect(get(w.get('[data-cohort="2024"]'), 'overview-terms').text()).toBe('Thiếu 2');
    expect(has(w, 'overview-failed')).toBe(false);
  });
});
