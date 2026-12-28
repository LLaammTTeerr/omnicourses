import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { RouterView } from 'vue-router';
import '../styles.css';
import { mockApi, sentBody } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { STEPS } from './answers.js';
import { NOT_STARTED } from './api.js';
import { ONBOARDING_MESSAGES } from './messages.js';

const PHONE_WIDTH = 360;
const DESKTOP_WIDTH = 1280;
const HEIGHT = 740;
const VISUALLY_HIDDEN_WIDTH = 1;

describe('OnboardingView in a real browser: the brand in the top bar', () => {
  afterEach(async () => {
    await page.viewport(DESKTOP_WIDTH, HEIGHT);
  });

  async function brandNameAt(width: number): Promise<HTMLElement> {
    await page.viewport(width, HEIGHT);
    mockApi({ 'GET /programs': { programs: [] } });
    const app = await setup('/onboarding', { onboarded: NOT_STARTED });
    mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router] } });
    await flushPromises();
    const home = page.getByRole('link', { name: 'OmniCourse' });
    await expect.element(home).toBeVisible();
    return home.element().querySelector<HTMLElement>('.name')!;
  }

  it('shows only the logo on a phone, and keeps the name for screen readers', async () => {
    const name = await brandNameAt(PHONE_WIDTH);
    expect(name.getBoundingClientRect().width).toBeLessThanOrEqual(VISUALLY_HIDDEN_WIDTH);
  });

  it('shows the name beside the logo on a wide screen', async () => {
    const name = await brandNameAt(DESKTOP_WIDTH);
    expect(name.getBoundingClientRect().width).toBeGreaterThan(VISUALLY_HIDDEN_WIDTH);
  });
});

describe('OnboardingView in a real browser: the steps', () => {
  const PROGRAMS = {
    programs: [{ code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null, trainingType: 'advanced', cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }, { code: 'ZZCLC', nameVi: 'Chương trình thử chưa hỗ trợ', nameEn: null, faculty: null, trainingType: null, cohortYears: [2025], offeredCohortYears: [] }],
  };

  it.each([DESKTOP_WIDTH, PHONE_WIDTH])('keeps the buttons at one height through all four steps and their errors at %i px', async (width) => {
    await page.viewport(width, HEIGHT);
    mockApi({ 'GET /programs': PROGRAMS, 'GET /users/me/onboarding': NOT_STARTED, 'PUT /users/me/onboarding': (init: RequestInit) => Response.json(sentBody(init)) });
    const app = await setup('/onboarding', { onboarded: NOT_STARTED });
    mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router], stubs: { transition: false } } });
    const next = page.getByRole('button', { name: ONBOARDING_MESSAGES.vi.next });
    await expect.element(next).toBeVisible();
    const top = () => document.querySelector('.wizard-nav')!.getBoundingClientRect().top;
    const arrived = (step: number) => expect.poll(() => [document.querySelector('[data-test="eyebrow"]')!.textContent, document.querySelectorAll('.step-panel').length]).toEqual([ONBOARDING_MESSAGES.vi.step(step, STEPS.length), 1]);
    const start = top();

    await next.click();
    await expect.element(page.getByRole('alert')).toHaveTextContent(ONBOARDING_MESSAGES.vi.pickProgram);
    expect(top()).toBe(start);
    await page.getByRole('radio', { name: ONBOARDING_MESSAGES.vi.programNotListed }).click();
    await expect.element(page.getByText(ONBOARDING_MESSAGES.vi.notListedNote)).toBeVisible();
    expect(top()).toBe(start);
    await page.getByRole('radio', { name: 'Chương trình Tiên tiến thử APCS' }).click();
    await next.click();
    await arrived(2);
    expect(top()).toBe(start);
    await page.getByRole('radio', { name: ONBOARDING_MESSAGES.vi.yearNotListed }).click();
    await expect.element(page.getByText(ONBOARDING_MESSAGES.vi.yearNotListedNote)).toBeVisible();
    expect(top()).toBe(start);
    await page.getByRole('radio', { name: '2024' }).click();
    await next.click();
    await arrived(3);
    expect(top()).toBe(start);
    await next.click();
    await arrived(4);
    expect(top()).toBe(start);
    await page.getByLabelText('Số tín chỉ mỗi học kỳ').fill('0');
    await expect.element(page.getByRole('alert')).toBeVisible();
    expect(top()).toBe(start);
  });

  it('moves the next step in from the right and the step before from the left', async () => {
    mockApi({ 'GET /programs': PROGRAMS });
    const app = await setup('/onboarding', { onboarded: { ...NOT_STARTED, program: 'APCS' } });
    mount(RouterView, { attachTo: document.body, global: { plugins: [app.pinia, app.router], stubs: { transition: false } } });
    await page.getByRole('button', { name: ONBOARDING_MESSAGES.vi.back }).click();
    const panel = () => [...document.querySelectorAll('.step-panel')].at(-1)!;
    const travel = () => getComputedStyle(panel()).getPropertyValue('--travel').trim();
    expect(travel()).toBe('-16px');
    await page.getByRole('button', { name: ONBOARDING_MESSAGES.vi.next }).click();
    expect(travel()).toBe('16px');
  });
});
