import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import { useLocale } from '../locale.js';
import { mockApi, status } from '../testing/fetch.js';
import { WARM_ROUTES_TIMEOUT_MS, warmRoutes } from '../testing/routes.js';
import { setup } from '../testing/signed-in.js';
import type { PlanTerm } from './api.js';
import { course, CURRICULUM, ELECTIVE_GROUP, listItem, plan, PLAN_ID, report } from './testing/fixtures.js';

const TERM_1_2026 = new Date('2026-10-01T03:00:00Z');
const CURRENT = { year: 2026, number: 1 as const };
const NEXT = { year: 2026, number: 2 as const };
const slot = { kind: 'slot' as const, courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 4 };
const SAVED: PlanTerm[] = [
  { term: CURRENT, placements: [course('ZZ101')] },
  { term: NEXT, placements: [course('ZZ201'), slot] },
];
const OPEN = '[data-test="list-term-codes"]';

let wrapper: VueWrapper | undefined;
const writeText = vi.fn<(text: string) => Promise<void>>();

beforeAll(() => warmRoutes({ name: 'plan', params: { id: PLAN_ID } }), WARM_ROUTES_TIMEOUT_MS);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: TERM_1_2026 });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  writeText.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  wrapper?.unmount();
  vi.useRealTimers();
});

async function render(terms = SAVED, lang: 'vi' | 'en' = 'en') {
  const fetch = mockApi({
    [`GET /plans/${PLAN_ID}`]: plan(terms),
    'GET /programs/APCS/curricula/2024': CURRICULUM,
    [`GET /plans/${PLAN_ID}/issues`]: report(),
    'GET /users/me/transcript': { rows: [] },
    'GET /plans': { plans: [listItem()] },
    'GET /users/me/audit': status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' }),
    [`PUT /plans/${PLAN_ID}/placements`]: () => Response.json({ ...plan(terms), check: report() }),
  });
  const { pinia, router } = await setup(`/plans/${PLAN_ID}`);
  useLocale().set(lang);
  wrapper = mount(RouterView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch };
}

const listed = (w: VueWrapper) => w.findAll('[data-test="term-course"]').map((row) => row.text());

describe('next term course codes in the plan editor (UC-10 A4)', () => {
  it('offers them in the column of the next term only', async () => {
    const { w } = await render();
    expect(w.findAll(OPEN)).toHaveLength(1);
    expect(w.get('[data-test="term-2026-2"]').find(OPEN).text()).toBe('Copy codes');
  });

  it('lists the column as it is on the board, without loading anything, and copies it', async () => {
    const { w, fetch } = await render();
    await w.get('[data-test="term-2026-1"] [data-test="later"]').trigger('click');
    await flushPromises();
    const requests = fetch.mock.calls.length;

    await w.get(OPEN).trigger('click');
    await flushPromises();

    expect(w.get('dialog[open] h2').text()).toBe('Course codes · Term 2 2026–2027');
    expect(listed(w)).toEqual(['ZZ201Giải thuật thử3 credits', 'Not chosen yetTự chọn Computer Science (C)4 credits', 'ZZ101Nhập môn thử4 credits']);
    expect(w.find('[data-test="choose-slot"]').exists()).toBe(false);
    await w.get('[data-test="copy-all"]').trigger('click');
    await flushPromises();
    expect(writeText).toHaveBeenLastCalledWith('ZZ201, ZZ101');
    expect(fetch.mock.calls.length).toBe(requests);

    await w.get('[data-test="close-term-codes"]').trigger('click');
    expect(w.find('[data-test="term-course"]').exists()).toBe(false);
  });

  it('speaks Vietnamese', async () => {
    const { w } = await render(SAVED, 'vi');
    expect(w.get(OPEN).text()).toBe('Chép mã học phần');
    await w.get(OPEN).trigger('click');
    expect(w.get('[data-test="close-term-codes"]').attributes('aria-label')).toBe('Đóng');
  });

  it('offers nothing when the next term holds no course code', async () => {
    const { w } = await render([{ term: CURRENT, placements: [course('ZZ101')] }, { term: NEXT, placements: [slot] }]);
    expect(w.find(OPEN).exists()).toBe(false);
  });
});
