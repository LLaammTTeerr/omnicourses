import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { useOnboarding } from '../onboarding/store.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { mockApi, restoreMocksAfterCheckingCalls, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import { readLastPlan, rememberLastPlan } from './last-plan.js';
import { FIRST_CHECK_WAIT_MS, usePlanSession, type PlanSession } from './session.js';
import { OTHER_ID, PLAN_ID, plan, report } from './testing/fixtures.js';

const HOOKS = { reset: () => undefined, opened: () => undefined, revert: () => undefined };
const PLAN_PATH = `/plans/${PLAN_ID}`;
const ISSUES_PATH = `${PLAN_PATH}/issues`;
const OTHER_PATH = `/plans/${OTHER_ID}`;
const OTHER_ACCOUNT = user({ id: '00000000-0000-4000-8000-000000000002', email: 'zz-other-student@example.com' });

function openEditor(planId: string) {
  let session: PlanSession | null = null;
  const editor = mount(
    defineComponent({
      setup() {
        session = usePlanSession(() => planId, HOOKS);
        return () => h('div');
      },
    }),
  );
  return { session: session!, editor };
}

function openPlan(): PlanSession {
  return openEditor(PLAN_ID).session;
}

function held() {
  let answer: (response: Response) => void = () => undefined;
  return {
    respond: () => new Promise<Response>((resolve) => (answer = resolve)),
    answer: (response: Response) => answer(response),
  };
}

function signInAs(account: typeof OTHER_ACCOUNT): void {
  const auth = useAuth();
  auth.clear();
  auth.token = 'zz-other-token';
  auth.user = account;
}

describe('opening a plan', () => {
  beforeEach(() => {
    localStorage.clear();
    signedInPinia();
    useOnboarding().seed(user().id, onboarding());
  });
  afterEach(() => {
    vi.useRealTimers();
    restoreMocksAfterCheckingCalls();
  });

  it('shows the plan only once its first check is in, so the board is drawn with its check', async () => {
    const issues = held();
    mockApi({ [`GET ${PLAN_PATH}`]: plan(), [`GET ${ISSUES_PATH}`]: issues.respond });

    const session = openPlan();
    await flushPromises();
    expect(session.plan.value).toBeNull();

    issues.answer(Response.json(report()));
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

  it('shows the plan with its check pending once the check has taken FIRST_CHECK_WAIT_MS, and takes the issues from that same request', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const issues = held();
    const fetch = mockApi({ [`GET ${PLAN_PATH}`]: plan(), [`GET ${ISSUES_PATH}`]: issues.respond });
    const issueRequests = () => fetch.mock.calls.filter(([input]) => String(input).endsWith(ISSUES_PATH));

    const session = openPlan();
    await flushPromises();
    await vi.advanceTimersByTimeAsync(FIRST_CHECK_WAIT_MS - 1);
    expect(session.plan.value).toBeNull();

    await vi.advanceTimersByTimeAsync(1);
    await flushPromises();
    expect(session.plan.value?.id).toBe(PLAN_ID);
    expect(session.issuesStatus.value).toBe('loading');
    expect(session.issues.value).toBeNull();

    issues.answer(Response.json(report()));
    await flushPromises();
    expect(session.issues.value?.report).toEqual(report());
    expect(session.issuesStatus.value).toBe('idle');
    expect(issueRequests()).toHaveLength(1);
  });

  it('neither shows nor remembers the plan when its first check finds the student signed out', async () => {
    rememberLastPlan(OTHER_ID);
    mockApi({ [`GET ${PLAN_PATH}`]: plan(), [`GET ${ISSUES_PATH}`]: status(401) });

    const session = openPlan();
    await flushPromises();

    expect(useAuth().signedIn).toBe(false);
    expect(readLastPlan()).toBeNull();
    expect(session.plan.value).toBeNull();
  });

  it('neither shows nor remembers a plan that arrives after another account signed in', async () => {
    const answer = held();
    const fetch = mockApi({ [`GET ${PLAN_PATH}`]: answer.respond, [`GET ${ISSUES_PATH}`]: report() });
    const issueRequests = () => fetch.mock.calls.filter(([input]) => String(input).endsWith(ISSUES_PATH));

    const session = openPlan();
    await flushPromises();
    signInAs(OTHER_ACCOUNT);
    answer.answer(Response.json(plan()));
    await flushPromises();

    expect(readLastPlan()).toBeNull();
    expect(session.plan.value).toBeNull();
    expect(issueRequests()).toHaveLength(0);
  });

  it.each([
    ['its first check answers', (checkOfLeft: ReturnType<typeof held>) => checkOfLeft.answer(Response.json(report()))],
    ['FIRST_CHECK_WAIT_MS runs out', () => vi.advanceTimersByTimeAsync(FIRST_CHECK_WAIT_MS)],
  ])('neither shows nor remembers a plan whose editor was left before it opened, when %s after another plan opened', async (_, settle) => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const checkOfLeft = held();
    mockApi({
      [`GET ${PLAN_PATH}`]: plan(),
      [`GET ${ISSUES_PATH}`]: checkOfLeft.respond,
      [`GET ${OTHER_PATH}`]: plan([], { id: OTHER_ID }),
      [`GET ${OTHER_PATH}/issues`]: report(),
    });

    const left = openEditor(PLAN_ID);
    await flushPromises();
    left.editor.unmount();
    openEditor(OTHER_ID);
    await flushPromises();
    expect(readLastPlan()).toBe(OTHER_ID);
    await settle(checkOfLeft);
    await flushPromises();

    expect(readLastPlan()).toBe(OTHER_ID);
    expect(left.session.plan.value).toBeNull();
  });

  it('neither checks nor remembers a plan whose editor was left before the plan arrived', async () => {
    const planOfLeft = held();
    const fetch = mockApi({
      [`GET ${PLAN_PATH}`]: planOfLeft.respond,
      [`GET ${ISSUES_PATH}`]: report(),
      [`GET ${OTHER_PATH}`]: plan([], { id: OTHER_ID }),
      [`GET ${OTHER_PATH}/issues`]: report(),
    });
    const issueRequests = () => fetch.mock.calls.filter(([input]) => String(input).endsWith(ISSUES_PATH));

    const left = openEditor(PLAN_ID);
    await flushPromises();
    left.editor.unmount();
    openEditor(OTHER_ID);
    await flushPromises();
    planOfLeft.answer(Response.json(plan()));
    await flushPromises();

    expect(readLastPlan()).toBe(OTHER_ID);
    expect(left.session.plan.value).toBeNull();
    expect(issueRequests()).toHaveLength(0);
  });
});
