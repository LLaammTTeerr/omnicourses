import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import { NOT_STARTED } from './onboarding/api.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { goalTerms } from './terms.js';
import { plan, PLAN_ID, report } from './plans/testing/fixtures.js';
import './styles.css';
import { hung, mockApi } from './testing/fetch.js';
import { describeElement, failingFirst, focused, pressEnterOn } from './testing/focus.js';
import { setup, signedInPinia } from './testing/signed-in.js';
import SharePlanDialog from './sharing/SharePlanDialog.vue';

const TOKEN = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';
const PLAN = `GET /plans/${PLAN_ID}`;
const PLAN_ROUTES = { 'GET /users/me/transcript': hung, 'GET /plans': hung, 'GET /users/me/audit': hung };

interface RetryCase {
  screen: string;
  path: string;
  failing: string;
  routes?: Record<string, unknown>;
  retry: string;
  target: string;
  signedIn?: boolean;
  notOnboarded?: boolean;
  failures?: number;
  opener?: string;
}

const CASES: RetryCase[] = [
  { screen: 'the calendar', path: '/calendar', failing: 'GET /academic-calendar', retry: '[role="alert"] button', target: 'h1' },
  { screen: 'the notifications', path: '/notifications', failing: 'GET /notifications', routes: { 'GET /notifications/unread-count': { unread: 0 } }, retry: '[role="alert"] button', target: 'h1' },
  { screen: 'the transcript', path: '/transcript', failing: 'GET /users/me/transcript', routes: { 'GET /programs/APCS/curricula/2024': hung }, retry: '[role="alert"] button', target: 'h1' },
  { screen: 'the sessions in Settings', path: '/settings', failing: 'GET /auth/sessions', routes: { 'GET /programs': hung }, retry: '[aria-labelledby="security-title"] [role="alert"] button', target: '#security-title' },
  { screen: 'the study settings', path: '/settings', failing: 'GET /programs', routes: { 'GET /auth/sessions': hung }, retry: '#study button', target: '#study-title' },
  { screen: 'the guide list', path: '/guides', failing: 'GET /guides', retry: '[role="alert"] button', target: 'h1' },
  { screen: 'a guide', path: '/guides/zz-fresh', failing: 'GET /guides/zz-fresh', retry: '[role="alert"] button', target: '.guide-page' },
  { screen: 'a shared plan', path: `/shared/${TOKEN}`, failing: `GET /shared-plans/${TOKEN}`, retry: '[data-test="shared-failed"] button', target: '.shared-plan-page', signedIn: false },
  { screen: 'the explorer', path: '/explorer', failing: 'GET /programs/APCS/curricula/2024', routes: { 'GET /programs': hung, 'GET /programs/APCS/curricula/2024/standing': hung }, retry: '[role="alert"] button', target: 'h1' },
  { screen: 'the degree audit', path: '/audit', failing: 'GET /users/me/audit', retry: '[role="alert"] button', target: 'h1' },
  {
    screen: 'the dashboard',
    path: '/dashboard',
    failing: 'GET /users/me/audit',
    routes: { 'GET /plans': hung, 'GET /notifications': hung, 'GET /academic-calendar': hung, 'GET /users/me/onboarding': hung },
    retry: '[role="alert"] button',
    target: 'h1',
  },
  { screen: 'onboarding', path: '/onboarding', failing: 'GET /programs', routes: { 'GET /users/me/onboarding': NOT_STARTED }, retry: '[role="alert"] button', target: '.wizard-body', notOnboarded: true },
  { screen: 'a plan', path: `/plans/${PLAN_ID}`, failing: PLAN, routes: PLAN_ROUTES, retry: '[role="alert"] button', target: 'h1' },
  {
    screen: 'the courses of a plan',
    path: `/plans/${PLAN_ID}`,
    failing: 'GET /programs/APCS/curricula/2024',
    routes: { [PLAN]: plan(), [`${PLAN}/issues`]: report(), ...PLAN_ROUTES },
    retry: '[data-test="tray"] [role="alert"] button',
    target: '.tray-tools',
    opener: '[data-test="courses-toggle"]',
  },
  {
    screen: 'the checks of a plan',
    path: `/plans/${PLAN_ID}`,
    failing: `${PLAN}/issues`,
    routes: { [PLAN]: plan(), 'GET /programs/APCS/curricula/2024': hung, ...PLAN_ROUTES },
    retry: '[data-test="issues-failed"] button',
    target: '.side-body',
    opener: '[data-test="issues-toggle"]',
  },
  {
    screen: 'the check strip of a plan',
    path: `/plans/${PLAN_ID}`,
    failing: `${PLAN}/issues`,
    routes: { [PLAN]: plan(), 'GET /programs/APCS/curricula/2024': hung, ...PLAN_ROUTES },
    retry: '[data-test="strip-failed"] button',
    target: 'h1',
  },
  { screen: 'the plan generator', path: '/plans/generate', failing: 'GET /users/me/onboarding', routes: { 'GET /users/me/audit': hung }, retry: '[data-test="generator-load-failed"] button', target: 'h1', notOnboarded: true, failures: 2 },
  { screen: 'opening the planner', path: '/plans', failing: 'GET /plans', retry: '[data-test="entry-failed"] button', target: '.page' },
];

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('Try again after a failed load, in a real browser: where focus goes once the failure notice is gone (APG dialog pattern, note 2)', () => {
  it.each(CASES)('moves focus from Try again on $screen to $target', async ({ path, failing, routes, retry, target, signedIn = true, notOnboarded = false, failures, opener }) => {
    localStorage.clear();
    mockApi({ [failing]: failingFirst(failures), ...routes });
    const app = await setup(path, { signedIn, ...(notOnboarded ? { onboarded: null } : {}) });
    mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    if (opener) {
      await expect.poll(() => document.querySelector(opener)).not.toBeNull();
      document.querySelector<HTMLButtonElement>(opener)!.click();
    }
    await expect.poll(() => document.querySelector(retry)).not.toBeNull();
    const button = document.querySelector(retry)!;
    await pressEnterOn(button);
    await expect.poll(() => button.isConnected).toBe(false);
    const expected = document.querySelector(target);
    await expect.poll(focused).toBe(describeElement(expected));
    expect(document.activeElement).toBe(expected);
  });
});

describe('Try again after a failed plan generation, in a real browser', () => {
  it('moves focus to Cancel while the plan is made again', async () => {
    mockApi({ 'GET /users/me/onboarding': onboarding({ targetGraduationTerm: goalTerms()[0]! }), 'GET /users/me/audit': hung, 'POST /plans/generate': failingFirst() });
    const app = await setup('/plans/generate', { onboarded: null });
    mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => document.querySelector('form.generator-form [type="submit"]')).not.toBeNull();
    await pressEnterOn(document.querySelector('form.generator-form [type="submit"]')!);
    await expect.poll(() => document.querySelector('[data-test="generator-failed"] button')).not.toBeNull();
    const retry = document.querySelector('[data-test="generator-failed"] button')!;
    await pressEnterOn(retry);
    await expect.poll(() => retry.isConnected).toBe(false);
    await expect.poll(focused).toBe('generator-cancel');
  });
});

describe('Try again in the share dialog, in a real browser', () => {
  it('moves focus to the dialog title, keeping it inside the dialog', async () => {
    mockApi({ [`GET /plans/${PLAN_ID}/share`]: failingFirst() });
    mount(SharePlanDialog, { props: { open: true, planId: PLAN_ID, planName: 'Kế hoạch chính' }, attachTo: document.body, global: { plugins: [signedInPinia()] } });
    await expect.poll(() => document.querySelector('[data-test="share-load-failed"] button')).not.toBeNull();
    const retry = document.querySelector('[data-test="share-load-failed"] button')!;
    await pressEnterOn(retry);
    await expect.poll(() => retry.isConnected).toBe(false);
    await expect.poll(focused).toBe('share-plan-title');
  });
});
