import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView, type Router } from 'vue-router';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { rememberLastPlan } from './last-plan.js';
import { listItem, OTHER_ID, PLAN_ID, plan } from './testing/fixtures.js';

let wrapper: VueWrapper | undefined;
const SLOW_IMPORT_MS = 5_000;
let router: Router;

const opened = (id: string) => ({ [`GET /plans/${id}`]: status(500), [`GET /plans/${id}/issues`]: status(500), 'GET /programs/APCS/curricula/2024': status(500) });

async function render(routes: Record<string, unknown>, options: Parameters<typeof setup>[1] = {}) {
  const fetch = mockApi(routes);
  const app = await setup('/plans', options);
  router = app.router;
  wrapper = mount(RouterView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
  await vi.waitFor(() => expect(router.currentRoute.value.name !== 'plans' || wrapper!.find('[data-test="entry-failed"]').exists()).toBe(true), { timeout: SLOW_IMPORT_MS });
  await flushPromises();
  return { w: wrapper, fetch };
}

describe('PlannerEntry (F5)', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('opens the plan the student had open last', async () => {
    rememberLastPlan(OTHER_ID);
    await render({ 'GET /plans': { plans: [listItem(), listItem({ id: OTHER_ID })] }, ...opened(OTHER_ID) });
    expect(router.currentRoute.value.fullPath).toBe(`/plans/${OTHER_ID}`);
  });

  it('opens the first plan when the last one is gone or unknown', async () => {
    rememberLastPlan('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
    await render({ 'GET /plans': { plans: [listItem(), listItem({ id: OTHER_ID })] }, ...opened(PLAN_ID) });
    expect(router.currentRoute.value.fullPath).toBe(`/plans/${PLAN_ID}`);
  });

  it('makes a "Default plan" on the student’s program and cohort when there is none, and opens it', async () => {
    let body: unknown;
    await render({
      'GET /plans': { plans: [] },
      'POST /plans': (init: RequestInit) => ((body = sentBody(init)), Response.json(plan([], { id: OTHER_ID }), { status: 201 })),
      ...opened(OTHER_ID),
    });
    expect(body).toEqual({ name: 'Lộ trình mặc định', programCode: 'APCS', cohortYear: 2024 });
    expect(router.currentRoute.value.fullPath).toBe(`/plans/${OTHER_ID}`);
  });

  it('makes the default plan on the cohort the API knows, not on the copy a reload starts from', async () => {
    let body: unknown;
    await render(
      {
        'GET /plans': { plans: [] },
        'GET /users/me/onboarding': onboarding({ cohort: 2025 }),
        'POST /plans': (init: RequestInit) => ((body = sentBody(init)), Response.json(plan([], { id: OTHER_ID }), { status: 201 })),
        ...opened(OTHER_ID),
      },
      { reloaded: true },
    );
    expect(body).toEqual({ name: 'Lộ trình mặc định', programCode: 'APCS', cohortYear: 2025 });
  });

  it('stays where the student went when they leave before the plans arrive', async () => {
    let plansArrive!: () => void;
    const plansOnTheirWay = new Promise<void>((resolve) => (plansArrive = resolve));
    const fetch = mockApi({ 'GET /plans': () => plansOnTheirWay.then(() => Response.json({ plans: [listItem()] })), ...opened(PLAN_ID) });
    const app = await setup('/plans');
    router = app.router;
    wrapper = mount(RouterView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled(), { timeout: SLOW_IMPORT_MS });
    let letTheLeavingThrough!: () => void;
    const leavingHeld = new Promise<void>((resolve) => (letTheLeavingThrough = resolve));
    router.beforeEach(() => leavingHeld);
    const leaving = router.push({ name: 'plan-list' });
    plansArrive();
    await flushPromises();
    letTheLeavingThrough();
    await leaving;
    await flushPromises();
    expect(router.currentRoute.value.name).toBe('plan-list');
  });

  it('shows the plans list, which says what to do, when the student has no program yet', async () => {
    await render({ 'GET /plans': { plans: [] } }, { onboarded: onboarding({ program: null, cohort: null }) });
    expect(router.currentRoute.value.name).toBe('plan-list');
  });

  it('offers a retry and the list when the plans cannot be read', async () => {
    const { w } = await render({ 'GET /plans': status(500) });
    expect(w.get('[data-test="entry-failed"]').text()).toContain('Mọi lộ trình');
    expect(router.currentRoute.value.name).toBe('plans');
  });

  describe('after the student has left the page', () => {
    const later = () => {
      let answer!: (r: Response) => void;
      const response = new Promise<Response>((resolve) => (answer = resolve));
      return { response, answer };
    };

    async function enter(routes: Record<string, unknown>) {
      mockApi({ 'GET /guides': { guides: [] }, ...routes });
      const app = await setup('/guides');
      router = app.router;
      wrapper = mount(RouterView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
    }

    async function go(path: string) {
      await router.push(path);
      await flushPromises();
    }

    it('does not pull the student back to the planner when the plans arrive late', async () => {
      const plans = later();
      await enter({ 'GET /plans': () => plans.response, ...opened(PLAN_ID) });
      await go('/plans');
      await go('/privacy');
      plans.answer(Response.json({ plans: [listItem()] }));
      await flushPromises();
      expect(router.currentRoute.value.fullPath).toBe('/privacy');
    });

    it('makes one default plan when the student comes back before the plans arrive', async () => {
      const answers: ((r: Response) => void)[] = [];
      let posts = 0;
      await enter({
        'GET /plans': () => new Promise<Response>((resolve) => answers.push(resolve)),
        'POST /plans': () => (posts++, Response.json(plan([], { id: OTHER_ID }), { status: 201 })),
        ...opened(OTHER_ID),
      });
      await go('/plans');
      await go('/privacy');
      await go('/plans');
      for (const answer of answers) answer(Response.json({ plans: [] }));
      await flushPromises();
      expect(posts).toBe(1);
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${OTHER_ID}`);
    });

    it('makes one default plan when the student comes back while it is being made', async () => {
      const made = later();
      let posts = 0;
      await enter({
        'GET /plans': { plans: [] },
        'POST /plans': () => (posts++, made.response),
        ...opened(OTHER_ID),
      });
      await go('/plans');
      await go('/privacy');
      await go('/plans');
      made.answer(Response.json(plan([], { id: OTHER_ID }), { status: 201 }));
      await flushPromises();
      expect(posts).toBe(1);
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${OTHER_ID}`);
    });

    it('makes one default plan when it is made before the plans asked for on coming back arrive', async () => {
      const made = later();
      const secondList = later();
      let lists = 0;
      let posts = 0;
      await enter({
        'GET /plans': () => (++lists === 1 ? Response.json({ plans: [] }) : secondList.response),
        'POST /plans': () => (posts++, made.response),
        ...opened(OTHER_ID),
      });
      await go('/plans');
      await go('/privacy');
      await go('/plans');
      made.answer(Response.json(plan([], { id: OTHER_ID }), { status: 201 }));
      await flushPromises();
      secondList.answer(Response.json({ plans: [] }));
      await flushPromises();
      expect(posts).toBe(1);
      expect(router.currentRoute.value.fullPath).toBe(`/plans/${OTHER_ID}`);
    });
  });
});
