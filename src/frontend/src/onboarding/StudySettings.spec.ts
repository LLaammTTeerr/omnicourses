import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { Program } from '../curriculum/api.js';
import { useToast } from '../shell/toast.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { NOT_STARTED, type Onboarding } from './api.js';
import StudySettings from './StudySettings.vue';
import { onboarding } from './testing/fixtures.js';
import { chooseOption, optionsOf } from '../testing/select.js';
import { GOAL_MESSAGES, STUDY_MESSAGES } from './messages.js';

const PROGRAMS: Program[] = [{ code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null, trainingType: 'advanced', cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }];

let wrapper: VueWrapper | undefined;

async function render(saved: Onboarding, routes: Record<string, unknown> = {}) {
  const fetch = mockApi({
    'GET /programs': { programs: PROGRAMS },
    'PUT /users/me/onboarding': (init: RequestInit) => Response.json(sentBody(init)),
    ...routes,
  });
  const app = await setup('/settings', { onboarded: saved });
  wrapper = mount(StudySettings, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch };
}

const value = (w: VueWrapper, selector: string) => (w.get(selector).element as HTMLInputElement).value;

describe('StudySettings (UC-01 A9)', () => {
  it('shows the saved answers and saves the whole object, still finished', async () => {
    const { w, fetch } = await render(onboarding());
    const [program, cohort] = w.findAll('.study-program [role="combobox"]');
    expect(program!.attributes('aria-label')).toBe(STUDY_MESSAGES.vi.program);
    expect(cohort!.attributes('aria-label')).toBe(STUDY_MESSAGES.vi.cohort);
    expect(program!.element.closest('label')).toBeNull();
    expect(cohort!.element.closest('label')).toBeNull();
    expect(program!.text()).toBe('Chương trình Tiên tiến thử');
    expect(cohort!.text()).toBe('Khóa 2024');
    expect(w.get('#study-graduation').text()).toBe('HK2 2027–2028');
    expect(value(w, '#study-credits')).toBe('18');
    expect(w.get('#study-internship').text()).toBe(GOAL_MESSAGES.vi.noInternship);

    await chooseOption(cohort!, 'Khóa 2025');
    await w.get('#study-credits').setValue('');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(sentBody(fetch.mock.calls.find(([, init]) => init?.method === 'PUT')![1])).toEqual(onboarding({ cohort: 2025, creditsPerTerm: null }));
    expect(useToast().message).toBe(STUDY_MESSAGES.vi.saved);
  });

  describe('a saved program or cohort that is no longer offered (#480)', () => {
    const OTHER: Program = { code: 'ZZP', nameVi: 'Chương trình thử khác', nameEn: null, faculty: null, trainingType: null, cohortYears: [2030], offeredCohortYears: [2030] };
    const withdrawn = (text: string) => STUDY_MESSAGES.vi.notOffered(text);
    const disabledOptions = (trigger: Parameters<typeof optionsOf>[0]) =>
      [...trigger.element.closest('.ui-select')!.querySelectorAll('[role="option"][aria-disabled="true"]')].map((o) => o.textContent?.trim());

    it('shows the saved cohort, unselectable, and saves it unchanged', async () => {
      const { w, fetch } = await render(onboarding({ cohort: 2023 }));
      const [, cohort] = w.findAll('.study-program [role="combobox"]');
      expect(cohort!.text()).toBe(withdrawn('Khóa 2023'));
      await cohort!.trigger('click');
      expect(optionsOf(cohort!)).toEqual([withdrawn('Khóa 2023'), 'Khóa 2024', 'Khóa 2025']);
      expect(disabledOptions(cohort!)).toEqual([withdrawn('Khóa 2023')]);
      await w.get('form').trigger('submit');
      await flushPromises();
      expect(sentBody(fetch.mock.calls.find(([, init]) => init?.method === 'PUT')![1])).toEqual(onboarding({ cohort: 2023 }));
    });

    it('gives the saved cohort back when the student returns to the saved program', async () => {
      const { w } = await render(onboarding({ cohort: 2023 }), { 'GET /programs': { programs: [...PROGRAMS, OTHER] } });
      const [program, cohort] = w.findAll('.study-program [role="combobox"]');
      await chooseOption(program!, 'Chương trình thử khác');
      expect(cohort!.text()).toBe('Khóa 2030');
      expect(optionsOf(cohort!)).toEqual(['Khóa 2030']);
      await chooseOption(program!, 'Chương trình Tiên tiến thử');
      expect(cohort!.text()).toBe(withdrawn('Khóa 2023'));
    });

    it('shows a saved program with no offered cohort left, unselectable', async () => {
      const closed: Program = { ...PROGRAMS[0]!, offeredCohortYears: [] };
      const { w } = await render(onboarding(), { 'GET /programs': { programs: [closed, OTHER] } });
      const [program, cohort] = w.findAll('.study-program [role="combobox"]');
      expect(program!.text()).toBe(withdrawn('Chương trình Tiên tiến thử'));
      expect(cohort!.text()).toBe(withdrawn('Khóa 2024'));
      await program!.trigger('click');
      expect(optionsOf(program!)).toEqual(['Chương trình thử khác', withdrawn('Chương trình Tiên tiến thử')]);
      expect(disabledOptions(program!)).toEqual([withdrawn('Chương trình Tiên tiến thử')]);
    });
  });

  it('does not send credits that are not a whole number of 1 or more', async () => {
    const { w, fetch } = await render(onboarding());
    await w.get('#study-credits').setValue('2,5');
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.get('[data-test="credits-error"]').text()).toBe(GOAL_MESSAGES.vi.creditsProblems.whole);
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });

  it('shows a refused goal under its field', async () => {
    const { w } = await render(onboarding(), {
      'PUT /users/me/onboarding': status(400, { statusCode: 400, code: 'validation_failed', message: ['targetGraduationTerm must be from 2026–2027 term 1 (the current term) to 2034–2035 term 3'] }),
    });
    await w.get('form').trigger('submit');
    await flushPromises();
    expect(w.get('#study-graduation-error').text()).toContain('targetGraduationTerm must be from');
    expect(w.get('#study-graduation').attributes('aria-invalid')).toBe('true');
  });

  it('marks the API’s English messages as English and keeps its own credits check in the page’s language', async () => {
    const refused = await render(onboarding(), {
      'PUT /users/me/onboarding': status(400, { statusCode: 400, code: 'validation_failed', message: ['internshipTerm must be a term of the plan', 'program must be a listed program'] }),
    });
    await refused.w.get('form').trigger('submit');
    await flushPromises();
    expect(refused.w.get('#study-internship-error').attributes('lang')).toBe('en');
    expect(refused.w.findAll('[role="alert"] p[lang="en"]').map((p) => p.text())).toEqual(['program must be a listed program']);
    refused.w.unmount();

    const own = await render(onboarding());
    await own.w.get('#study-credits').setValue('2,5');
    await own.w.get('form').trigger('submit');
    await flushPromises();
    expect(own.w.get('[data-test="credits-error"]').attributes('lang')).toBeUndefined();
  });

  it('says the degree audit will change once another cohort is picked, and not before', async () => {
    const { w } = await render(onboarding());
    const notice = () => w.find('[data-test="audit-changes"]').exists();
    const [, cohort] = w.findAll('.study-program [role="combobox"]');
    expect(notice()).toBe(false);
    await chooseOption(cohort!, 'Khóa 2025');
    expect(notice()).toBe(true);
    await chooseOption(cohort!, 'Khóa 2024');
    expect(notice()).toBe(false);
  });

  it('sends a student who has not finished onboarding back to it', async () => {
    const { w } = await render({ ...NOT_STARTED, program: 'APCS', cohort: 2024 });
    expect(w.find('[data-test="study-form"]').exists()).toBe(false);
    expect(w.get('[data-test="finish-onboarding"]').attributes('href')).toBe('/onboarding');
  });

  it('shows an error with Retry when GET /programs fails even if saved answers succeeded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failPrograms = true;
    const { w, fetch } = await render(onboarding(), {
      'GET /programs': () => (failPrograms ? status(503)() : Response.json({ programs: PROGRAMS })),
    });
    expect(w.find('[data-test="study-form"]').exists()).toBe(false);
    expect(w.get('[role="alert"]').text()).toContain(STUDY_MESSAGES.vi.loadFailed);

    failPrograms = false;
    await w.get('#study button').trigger('click');
    await flushPromises();
    expect(w.find('[data-test="study-form"]').exists()).toBe(true);
    expect(w.findAll('.study-program [role="combobox"]')[0]!.text()).toBe('Chương trình Tiên tiến thử');
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/programs'))).toHaveLength(2);
  });
});
