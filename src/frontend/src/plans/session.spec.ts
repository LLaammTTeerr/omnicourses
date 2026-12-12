import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { user } from '../auth/testing/fixtures.js';
import { useOnboarding } from '../onboarding/store.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { mockApi, restoreMocksAfterCheckingCalls, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import { usePlanSession, type PlanSession } from './session.js';
import { PLAN_ID, plan, report } from './testing/fixtures.js';

const HOOKS = { reset: () => undefined, opened: () => undefined, revert: () => undefined };
const PLAN_PATH = `/plans/${PLAN_ID}`;
const ISSUES_PATH = `${PLAN_PATH}/issues`;

function openPlan(): PlanSession {
  let session: PlanSession | null = null;
  mount(
    defineComponent({
      setup() {
        session = usePlanSession(() => PLAN_ID, HOOKS);
        return () => h('div');
      },
    }),
  );
  return session!;
}

describe('opening a plan', () => {
  beforeEach(() => {
    signedInPinia();
    useOnboarding().seed(user().id, onboarding());
  });
  afterEach(() => restoreMocksAfterCheckingCalls());

  it("asks for the plan's issues together with the plan, once, and shows them when the plan is there", async () => {
    let answerPlan: (answer: Response) => void = () => undefined;
    const fetch = mockApi({
      [`GET ${PLAN_PATH}`]: () => new Promise<Response>((resolve) => (answerPlan = resolve)),
      [`GET ${ISSUES_PATH}`]: report(),
    });
    const issueRequests = () => fetch.mock.calls.filter(([input]) => String(input).endsWith(ISSUES_PATH));

    const session = openPlan();
    await flushPromises();
    expect(issueRequests()).toHaveLength(1);

    answerPlan(Response.json(plan()));
    await flushPromises();
    expect(session.issues.value?.report).toEqual(report());
    expect(session.issuesStatus.value).toBe('idle');
    expect(issueRequests()).toHaveLength(1);
  });

  it('shows the plan only once its first check is in, so the board is drawn with its check', async () => {
    let answerIssues: (answer: Response) => void = () => undefined;
    mockApi({
      [`GET ${PLAN_PATH}`]: plan(),
      [`GET ${ISSUES_PATH}`]: () => new Promise<Response>((resolve) => (answerIssues = resolve)),
    });

    const session = openPlan();
    await flushPromises();
    expect(session.plan.value).toBeNull();

    answerIssues(Response.json(report()));
    await flushPromises();
    expect(session.plan.value?.id).toBe(PLAN_ID);
    expect(session.issues.value?.report).toEqual(report());
  });

  it('shows the plan when its first check fails, with the check marked failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockApi({ [`GET ${PLAN_PATH}`]: plan(), [`GET ${ISSUES_PATH}`]: status(503) });

    const session = openPlan();
    await flushPromises();

    expect(session.plan.value?.id).toBe(PLAN_ID);
    expect(session.issuesStatus.value).toBe('failed');
  });

  it("drops the plan's issues without a stray failure when the plan itself cannot be opened", async () => {
    mockApi({ [`GET ${PLAN_PATH}`]: status(404), [`GET ${ISSUES_PATH}`]: status(404) });

    const session = openPlan();
    await flushPromises();

    expect(session.plan.value).toBeNull();
    expect(session.issues.value).toBeNull();
  });
});
