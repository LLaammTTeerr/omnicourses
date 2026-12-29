import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { useLocale } from '../locale.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import '../styles.css';
import { mockApi, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import type { GeneratedPlan, PlanTerm } from './api.js';
import { CORE_GROUP, course, CURRICULUM, issue, listItem, OTHER_ID, plan, PLAN_ID, report, summary } from './testing/fixtures.js';

const DESKTOP = 1280;
const PHONE = 390;
const HEIGHT = 1000;
const HALF_PIXEL = 0.5;
const TOKEN = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';
const FIRST = { year: 2026, number: 1 } as const;
const SECOND = { year: 2026, number: 2 } as const;
const SAVED: PlanTerm[] = [
  { term: FIRST, placements: [course('ZZ101'), course('ZZ102')] },
  { term: SECOND, placements: [course('ZZ201')] },
];
const NEEDS_WORDS = { vi: 'Cần ZZ101', en: 'Needs ZZ101' };
const load = (term: PlanTerm['term'], credits: number) => ({ term, kind: 'main' as const, credits, caps: { min: 10, max: 22 } });
const CHECK = report({
  terms: [load(FIRST, 8), load(SECOND, 12)],
  issues: [
    issue({ code: 'prerequisite_not_met', kind: 'violation', term: FIRST, position: 1, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] }),
    issue({ code: 'load_below_minimum', kind: 'flag', term: FIRST, credits: 8, limit: 10 }),
  ],
});
const { planId: _planId, ...check } = CHECK;
const GENERATED: GeneratedPlan = {
  programCode: 'APCS', cohortYear: 2024, check, leftOut: [], goalNotMet: [], emptyTerms: [], estimatedGraduationTerm: SECOND,
  terms: SAVED.map(({ term, placements }) => ({ term, placements: placements.map((placement) => ({ ...placement, reason: { code: 'compulsory' as const, courseCode: null, term: null, requirementGroupId: CORE_GROUP } })) })),
};
const SHARED = {
  name: 'Kế hoạch thử', ownerName: null, updatedAt: '2026-11-25T14:20:00.000Z', issues: [], issueCodesNotShown: [],
  curriculum: { code: 'APCS2024', cohortYear: 2024, nameVi: 'CTĐT thử', nameEn: null, program: { code: 'APCS', nameVi: 'Chương trình thử', nameEn: null } },
  terms: [{ ...load(FIRST, 4), placements: [{ kind: 'course', courseCode: 'ZZ101', nameVi: 'Nhập môn thử', nameEn: null, credits: 4, requirementGroupName: null, requirementGroupNameEn: null }] }],
};
const ROUTES = {
  [`GET /plans/${PLAN_ID}`]: plan(SAVED),
  [`GET /plans/${PLAN_ID}/issues`]: CHECK,
  'GET /programs/APCS/curricula/2024': CURRICULUM,
  'GET /users/me/transcript': { rows: [] },
  'GET /users/me/onboarding': onboarding(),
  'GET /users/me/audit': status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' }),
  'POST /plans/generate': GENERATED,
  [`GET /shared-plans/${TOKEN}`]: SHARED,
};

describe('what stands still on the plan screens', () => {
  let host: HTMLDivElement;
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(async () => {
    await page.viewport(DESKTOP, HEIGHT);
    wrapper?.unmount();
    host.remove();
    vi.restoreAllMocks();
  });

  async function open(path: string, ready: string, width = DESKTOP): Promise<void> {
    await page.viewport(width, HEIGHT);
    const plans = path === '/plans/all' ? [listItem(), listItem({ id: OTHER_ID, name: 'Nhẹ tải thử' })] : [summary()];
    mockApi({ ...ROUTES, 'GET /plans': { plans } });
    const app = await setup(path, { signedIn: !path.startsWith('/shared') });
    wrapper = mount(RouterView, { attachTo: host, global: { plugins: [app.pinia, app.router] } });
    await expect.poll(() => host.querySelector(ready)).not.toBeNull();
  }
  async function settled(): Promise<void> {
    const ending = document.getAnimations().filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.all(ending.map((animation) => animation.finished.catch(() => undefined)));
  }
  const heights = (selector: string) => [...host.querySelectorAll(selector)].map((el) => el.getBoundingClientRect().height);
  const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

  async function generatedPreview(): Promise<void> {
    await open('/plans/new', 'form.generator-form');
    host.querySelector<HTMLFormElement>('form.generator-form')!.requestSubmit();
    await expect.poll(() => host.querySelector('[data-test="generated-placement"]')).not.toBeNull();
  }

  it.each([
    { screen: 'the editor', show: () => open(`/plans/${PLAN_ID}`, '[data-test="tile-ZZ102"] [data-state="needs"]') },
    { screen: 'the list of plans', show: () => open('/plans/all', '[data-test="plan"]') },
    { screen: 'the generator form', show: () => open('/plans/new', 'form.generator-form') },
    { screen: 'the generated plan', show: generatedPreview },
    { screen: 'a shared plan', show: () => open(`/shared/${TOKEN}`, '[data-test="shared-terms"]') },
  ])('no control or tile of $screen changes any box when the pointer comes over it', async ({ show }) => {
    await show();
    await settled();
    const targets = [...host.querySelectorAll<HTMLElement>('a, button:not(:disabled), .course-tile, .course-mini, [data-test="plan"]')].filter((el) => el.checkVisibility() && el.getBoundingClientRect().width > 1);
    expect(targets.length).toBeGreaterThan(0);
    const shape = () => [...host.querySelectorAll<HTMLElement>('*')].map((el) => [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight].join());
    await userEvent.unhover(document.body);
    for (const target of targets) {
      target.scrollIntoView({ block: 'center' });
      const before = shape();
      await userEvent.hover(target);
      expect(shape(), target.outerHTML.slice(0, 120)).toEqual(before);
    }
  });

  it.each([DESKTOP, PHONE].flatMap((width) => (['vi', 'en'] as const).map((lang) => ({ width, lang }))))('gives every tile one height and every term header one height, warned or not, at $width px in $lang', async ({ width, lang }) => {
    await open(`/plans/${PLAN_ID}`, '[data-test="tile-ZZ102"] [data-state="needs"]', width);
    useLocale().set(lang);
    await expect.poll(() => host.querySelector('[data-test="tile-ZZ102"] .course-word')?.textContent).toBe(NEEDS_WORDS[lang]);
    await settled();
    expect(host.querySelectorAll('[data-test="term-status"]').length).toBeGreaterThan(0);
    expect(spread(heights('.trow .course-tile'))).toBeLessThanOrEqual(HALF_PIXEL);
    expect(spread(heights('.term-head'))).toBeLessThanOrEqual(HALF_PIXEL);
  });
});
