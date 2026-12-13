import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { RouterView } from 'vue-router';
import '../styles.css';
import { hung, mockApi, status } from '../testing/fetch.js';
import { focused, pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import { CURRICULUM, OTHER_ID, plan, PLAN_ID, report, summary } from './testing/fixtures.js';

describe('PlanTabs in a real browser: where focus goes after the open plan is deleted from its tab (APG dialog pattern, note 2)', () => {
  let wrapper: VueWrapper | undefined;

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  it('moves focus to the heading of the plan that opens instead', async () => {
    let deleted = false;
    const both = [summary(), summary({ id: OTHER_ID, name: 'Kế hoạch khác' })];
    mockApi({
      'GET /plans': () => Response.json({ plans: deleted ? both.slice(1) : both }),
      [`GET /plans/${PLAN_ID}`]: plan(),
      [`GET /plans/${OTHER_ID}`]: plan([], { id: OTHER_ID, name: 'Kế hoạch khác' }),
      [`GET /plans/${PLAN_ID}/issues`]: report(),
      [`GET /plans/${OTHER_ID}/issues`]: report({ planId: OTHER_ID }),
      [`DELETE /plans/${PLAN_ID}`]: () => {
        deleted = true;
        return status(204)();
      },
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/transcript': hung,
      'GET /users/me/audit': hung,
    });
    const app = await setup(`/plans/${PLAN_ID}`);
    wrapper = mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => wrapper!.find('[data-test="delete-plan"]').exists()).toBe(true);
    await pressEnterOn(wrapper.get('[data-test="delete-plan"]').element);
    await expect.element(page.getByRole('button', { name: /Xóa/ }).last()).toBeVisible();
    await pressEnterOn(wrapper.get('[data-test="confirm-delete"]').element);
    await expect.poll(() => app.router.currentRoute.value.params.id).toBe(OTHER_ID);
    await expect.poll(() => wrapper!.findAll('[data-test="plan-tab"]')).toHaveLength(1);
    await expect.poll(focused).toBe('h1');
    expect(document.activeElement?.textContent).toBe('Kế hoạch khác');
  });
});
