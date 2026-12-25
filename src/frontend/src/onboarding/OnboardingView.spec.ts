import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { RouterView, type Router } from 'vue-router';
import type { Program } from '../curriculum/api.js';
import { useLocale } from '../locale.js';
import { useToast } from '../shell/toast.js';
import { mockApi, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import { NOT_STARTED, type Onboarding } from './api.js';
import { useOnboarding } from './store.js';
import { onboarding } from './testing/fixtures.js';
import { chooseOption } from '../testing/select.js';
import { GOAL_MESSAGES, ONBOARDING_MESSAGES } from './messages.js';
import { warmRoutes } from '../testing/routes.js';

const PROGRAMS: Program[] = [
  { code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: 'Advanced Program (test)', faculty: null, trainingType: 'advanced', cohortYears: [2023, 2024, 2025], offeredCohortYears: [2024, 2025] },
  { code: 'ZZCLC', nameVi: 'Chương trình thử chưa hỗ trợ', nameEn: null, faculty: null, trainingType: null, cohortYears: [2025], offeredCohortYears: [] },
];

let wrapper: VueWrapper | undefined;
let router: Router;

async function render(saved: Onboarding = NOT_STARTED, routes: Record<string, unknown> = {}) {
  let stored = saved;
  const fetch = mockApi({
    'GET /programs': { programs: PROGRAMS },
    'PUT /users/me/onboarding': (init: RequestInit) => Response.json((stored = sentBody(init) as Onboarding)),
    'GET /users/me/onboarding': () => Response.json(stored),
    'GET /users/me/transcript': { rows: [] },
    ...routes,
  });
  const app = await setup('/onboarding?redirect=/transcript', { onboarded: saved });
  router = app.router;
  wrapper = mount(RouterView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch };
}

const eyebrow = (w: VueWrapper) => w.get('[data-test="eyebrow"]').text();
const next = async (w: VueWrapper) => {
  await w.get('form').trigger('submit');
  await flushPromises();
};
const puts = (fetch: ReturnType<typeof mockApi>) => fetch.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([, init]) => sentBody(init));

beforeAll(() => warmRoutes('transcript', 'home'));

describe('OnboardingView (UC-01 steps 6–9)', () => {
  it('offers only the programs of this release, and says why another cannot be picked (A7)', async () => {
    const { w } = await render();
    expect(eyebrow(w)).toBe('Câu 1 / 4 · Chương trình');
    expect(w.get('h1').text()).toBe(ONBOARDING_MESSAGES.vi.questions.program);
    const apcs = w.get('[data-test="program-APCS"]');
    expect(apcs.text()).toContain('Chương trình Tiên tiến thử');
    expect(apcs.attributes('disabled')).toBeUndefined();
    expect(w.find('[data-test="program-ZZCLC"]').exists()).toBe(false);
    const other = w.get('[data-test="not-offered"]');
    expect(other.get('summary').text()).toBe('1 chương trình khác chưa hỗ trợ trong bản này');
    expect(other.text()).toContain('Chương trình thử chưa hỗ trợ · ZZCLC');

    await next(w);
    expect(w.get('[role="alert"]').text()).toBe(ONBOARDING_MESSAGES.vi.pickProgram);
    expect(eyebrow(w)).toBe('Câu 1 / 4 · Chương trình');
  });

  it('says no program is open yet when no cohort is offered at all, instead of an empty list (#480)', async () => {
    const { w } = await render(NOT_STARTED, { 'GET /programs': { programs: [PROGRAMS[1]] } });
    expect(w.findAll('button[data-test^="program-"]')).toEqual([]);
    expect(w.get('[data-test="program-note"]').text()).toBe(ONBOARDING_MESSAGES.vi.noProgramOffered);
    expect(w.get('[data-test="not-offered"]').text()).toContain('Chương trình thử chưa hỗ trợ · ZZCLC');
  });

  it('names the offered programs in the note when there are some', async () => {
    const { w } = await render();
    expect(w.get('[data-test="program-note"]').text()).toBe(ONBOARDING_MESSAGES.vi.programNote('APCS'));
  });

  it('offers "My program isn’t listed" as one more option of the program question, in both languages (#115)', async () => {
    const { w } = await render();
    const choice = w.get('[role="group"] button[data-test="not-listed-choice"]');
    expect(choice.text()).toBe(ONBOARDING_MESSAGES.vi.programNotListed);
    expect(choice.attributes('aria-pressed')).toBe('false');
    useLocale().set('en');
    await nextTick();
    expect(choice.text()).toBe('My program isn’t listed');
  });

  it('says only the listed programs are supported, gives a way out and saves nothing when the program is not listed (A7, #115)', async () => {
    const { w, fetch } = await render();
    const regions = statusRegions(w);
    await w.get('[data-test="not-listed-choice"]').trigger('click');
    expect(w.get('[data-test="not-listed-choice"]').attributes('aria-pressed')).toBe('true');
    const wayOut = w.get('[data-test="not-listed"]');
    expect(regions).toContain(statusRegionOf(wayOut));
    expect(wayOut.get('p').text()).toBe(ONBOARDING_MESSAGES.vi.notListedNote);
    expect(wayOut.findAll('a').map((a) => a.attributes('href'))).toEqual(['/guides', '/settings']);
    expect(wayOut.get('button[data-test="sign-out"]').text()).toBe(ONBOARDING_MESSAGES.vi.signOut);
    expect(w.find('button[type="submit"]').exists()).toBe(false);
    expect(puts(fetch)).toEqual([]);
    expect(router.currentRoute.value.name).toBe('onboarding');
  });

  it('signs the student out from the way out (#115)', async () => {
    const { w, fetch } = await render(NOT_STARTED, { 'POST /auth/sign-out': status(204) });
    await w.get('[data-test="not-listed-choice"]').trigger('click');
    await w.get('[data-test="sign-out"]').trigger('click');
    await flushPromises();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/auth/sign-out'), expect.objectContaining({ method: 'POST' }));
    expect(router.currentRoute.value.name).toBe('home');
  });

  it('goes on as usual when a listed program is picked after "not listed" (#115)', async () => {
    const { w, fetch } = await render();
    await w.get('[data-test="not-listed-choice"]').trigger('click');
    await w.get('[data-test="program-APCS"]').trigger('click');
    expect(w.get('[data-test="not-listed-choice"]').attributes('aria-pressed')).toBe('false');
    expect(w.find('[data-test="not-listed"]').exists()).toBe(false);
    await next(w);
    await w.get('[data-test="cohort-2024"]').trigger('click');
    await next(w);
    expect(puts(fetch)).toEqual([{ ...NOT_STARTED, program: 'APCS', cohort: 2024 }]);
  });

  it('gives the cohort question the same way out when the cohort is not listed, in both languages', async () => {
    const { w, fetch } = await render(onboarding({ cohort: null, finished: false }));
    await w.get('[data-test="cohort-2024"]').trigger('click');
    const choice = w.get('[role="group"] button[data-test="not-listed-choice"]');
    expect(choice.text()).toBe('Khóa của tôi không có trong danh sách');
    await choice.trigger('click');
    expect(choice.attributes('aria-pressed')).toBe('true');
    expect(w.get('[data-test="cohort-2024"]').attributes('aria-pressed')).toBe('false');
    const wayOut = w.get('[data-test="not-listed"]');
    expect(statusRegions(w)).toContain(statusRegionOf(wayOut));
    expect(wayOut.get('p').text()).toBe('Bản này chỉ hỗ trợ các khóa có trong danh sách.');
    expect(wayOut.findAll('a').map((a) => a.attributes('href'))).toEqual(['/guides', '/settings']);
    expect(wayOut.find('button[data-test="sign-out"]').exists()).toBe(true);
    expect(w.find('button[type="submit"]').exists()).toBe(false);
    useLocale().set('en');
    await nextTick();
    expect(choice.text()).toBe('My cohort isn’t listed');
    expect(wayOut.get('p').text()).toBe('Only the listed cohorts are supported in this release.');
    expect(puts(fetch)).toEqual([]);
    expect(w.text()).not.toContain(ONBOARDING_MESSAGES.en.cohortNote);

    await w.get('[data-test="cohort-2025"]').trigger('click');
    expect(w.find('[data-test="not-listed"]').exists()).toBe(false);
    expect(w.find('button[type="submit"]').exists()).toBe(true);
  });

  it('forgets "not listed" when the student goes back to the program', async () => {
    const { w } = await render(onboarding({ cohort: null, finished: false }));
    await w.get('[data-test="not-listed-choice"]').trigger('click');
    await w.get('.wizard-nav button[type="button"]').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="not-listed-choice"]').attributes('aria-pressed')).toBe('false');
    expect(w.get('[data-test="program-APCS"]').attributes('aria-pressed')).toBe('true');
    expect(w.find('button[type="submit"]').exists()).toBe(true);
  });

  it('drops the error of a step when the student goes back', async () => {
    const { w } = await render(onboarding({ cohort: null, finished: false }));
    const errors = () => w.findAll('#missing').map((error) => error.text());
    await next(w);
    expect(errors()).toEqual([ONBOARDING_MESSAGES.vi.pickCohort]);

    await w.get('.wizard-nav button[type="button"]').trigger('click');
    await flushPromises();
    expect(errors()).toEqual([]);
  });

  it('saves the whole object after each step, then finishes and opens the page asked for', async () => {
    const { w, fetch } = await render();
    await w.get('[data-test="program-APCS"]').trigger('click');
    expect(w.get('[data-test="program-APCS"]').attributes('aria-pressed')).toBe('true');
    await next(w);

    expect(w.findAll('[data-test^="cohort-"]').map((b) => b.text())).toEqual([expect.stringContaining('Khóa 2024'), expect.stringContaining('Khóa 2025')]);
    expect(document.activeElement).toBe(w.get('h1').element);
    await w.get('[data-test="cohort-2025"]').trigger('click');
    await next(w);
    expect(puts(fetch)).toEqual([{ ...NOT_STARTED, program: 'APCS', cohort: 2025 }]);

    expect(eyebrow(w)).toBe('Câu 3 / 4 · Mục tiêu');
    await chooseOption(w.get('#onboarding-graduation'), 'HK2 2027–2028');
    await next(w);

    expect(eyebrow(w)).toBe('Câu 4 / 4 · Tải học');
    await w.get('#onboarding-credits').setValue('40');
    await chooseOption(w.get('#onboarding-internship'), 'Không thực tập');
    expect(w.get('button[type="submit"]').text()).toBe('Xong');
    await next(w);

    expect(puts(fetch).at(-1)).toEqual({
      program: 'APCS',
      cohort: 2025,
      targetGraduationTerm: { year: 2027, number: 2 },
      creditsPerTerm: 40,
      internshipTerm: 'none',
      finished: true,
    });
    expect(router.currentRoute.value.fullPath).toBe('/transcript');
    expect(useToast().message).toBe(ONBOARDING_MESSAGES.vi.finished);
  });

  it('leaves for the page asked for and saves nothing when setup was finished elsewhere', async () => {
    const { w, fetch } = await render(onboarding({ finished: false }), { 'GET /users/me/onboarding': onboarding() });
    await next(w);
    expect(puts(fetch)).toEqual([]);
    expect(router.currentRoute.value.fullPath).toBe('/transcript');
    expect(useOnboarding().answers).toEqual(onboarding());
  });

  it('saves nothing and keeps the step when it cannot check that setup is still unfinished', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w, fetch } = await render(onboarding({ finished: false }), { 'GET /users/me/onboarding': status(503) });
    await next(w);
    expect(puts(fetch)).toEqual([]);
    expect(eyebrow(w)).toBe('Câu 3 / 4 · Mục tiêu');
    expect(w.get('[data-test="save-failed"]').text()).toBe(ONBOARDING_MESSAGES.vi.saveFailed);
  });

  it.each([
    [400, 'credits-error'],
    [503, 'save-failed'],
  ])('stays and says so when Finish is answered %i after setup was finished elsewhere', async (code, shownAs) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let elsewhere = onboarding({ finished: false });
    const refused = () => Response.json({ message: ['creditsPerTerm is too large to store'] }, { status: code });
    const { w } = await render(elsewhere, {
      'GET /users/me/onboarding': () => Response.json(elsewhere),
      'PUT /users/me/onboarding': (init: RequestInit) => ((sentBody(init) as Onboarding).finished ? refused() : Response.json(sentBody(init))),
    });
    await next(w);
    elsewhere = onboarding();
    await next(w);
    expect(router.currentRoute.value.path).toBe('/onboarding');
    expect(eyebrow(w)).toBe('Câu 4 / 4 · Tải học');
    expect(w.find(`[data-test="${shownAs}"]`).exists()).toBe(true);
  });

  it('stays on a later Next that cannot reach the server after a Finish that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let elsewhere = onboarding({ finished: false });
    let offline = false;
    const { w } = await render(elsewhere, {
      'GET /users/me/onboarding': () => (offline ? status(503) : Response.json(elsewhere)),
      'PUT /users/me/onboarding': (init: RequestInit) => ((sentBody(init) as Onboarding).finished ? status(503) : Response.json(sentBody(init))),
    });
    await next(w);
    elsewhere = onboarding();
    await next(w);
    offline = true;
    await w.get('.wizard-nav button[type="button"]').trigger('click');
    await next(w);
    expect(router.currentRoute.value.path).toBe('/onboarding');
    expect(w.find('[data-test="save-failed"]').exists()).toBe(true);
  });

  it('holds Next while the check is slow, then saves what was on screen when it was pressed', async () => {
    let answer!: (response: Response) => void;
    const saved = onboarding({ finished: false });
    const { w, fetch } = await render(saved, { 'GET /users/me/onboarding': () => new Promise<Response>((resolve) => (answer = resolve)) });
    await next(w);
    expect(w.get('button[type="submit"]').attributes('disabled')).toBeDefined();
    expect(puts(fetch)).toEqual([]);
    await chooseOption(w.get('#onboarding-graduation'), 'HK1 2028–2029');
    answer(Response.json(saved));
    await flushPromises();
    expect(puts(fetch)).toEqual([saved]);
    expect(eyebrow(w)).toBe('Câu 4 / 4 · Tải học');
  });

  it('resumes at the first unanswered step (A8)', async () => {
    const { w } = await render(onboarding({ finished: false, targetGraduationTerm: null }));
    expect(eyebrow(w)).toBe('Câu 3 / 4 · Mục tiêu');
  });

  it('returns to the question that was left when Back is pressed during its save', async () => {
    let answer!: (response: Response) => void;
    const saved = onboarding({ finished: false, targetGraduationTerm: null });
    const { w } = await render(saved, { 'PUT /users/me/onboarding': () => new Promise<Response>((resolve) => (answer = resolve)) });
    await next(w);
    await w.get('.wizard-nav button[type="button"]').trigger('click');
    expect(eyebrow(w)).toBe('Câu 2 / 4 · Khóa');
    answer(Response.json(saved));
    await flushPromises();
    expect(eyebrow(w)).toBe('Câu 3 / 4 · Mục tiêu');
  });

  it('takes any whole number of credits of 1 or more, and refuses the rest before sending', async () => {
    const { w, fetch } = await render(onboarding({ finished: false, creditsPerTerm: null }));
    await next(w);
    await w.get('#onboarding-credits').setValue('0');
    expect(w.get('[data-test="credits-error"]').text()).toBe(GOAL_MESSAGES.vi.creditsProblems.whole);
    expect(w.get('#onboarding-credits').attributes('aria-invalid')).toBe('true');
    const before = puts(fetch).length;
    await next(w);
    expect(puts(fetch)).toHaveLength(before);
    expect(router.currentRoute.value.name).toBe('onboarding');
  });

  it('shows the API’s message under the field it names, on that field’s step (400)', async () => {
    const { w } = await render(onboarding({ finished: false }), {
      'PUT /users/me/onboarding': status(400, { statusCode: 400, code: 'validation_failed', message: ['creditsPerTerm is too large to store'] }),
    });
    expect(eyebrow(w)).toBe('Câu 3 / 4 · Mục tiêu');
    await next(w);
    expect(eyebrow(w)).toBe('Câu 4 / 4 · Tải học');
    expect(w.get('[data-test="credits-error"]').text()).toBe('creditsPerTerm is too large to store');
    expect(router.currentRoute.value.name).toBe('onboarding');
  });

  it('marks the API’s English message under a field as English inside the Vietnamese page (400)', async () => {
    const { w } = await render(onboarding({ finished: false }), {
      'PUT /users/me/onboarding': status(400, { statusCode: 400, code: 'validation_failed', message: ['creditsPerTerm is too large to store'] }),
    });
    await next(w);
    expect(w.get('[data-test="credits-error"]').attributes('lang')).toBe('en');
  });

  it('marks a refused answer’s English reason as English under the Vietnamese lead (400)', async () => {
    const { w } = await render(onboarding({ finished: false }), {
      'PUT /users/me/onboarding': status(400, { statusCode: 400, code: 'validation_failed', message: ['cohort must be a cohort of the program'] }),
    });
    await next(w);
    const rejected = w.get('[data-test="rejected"]');
    expect(rejected.text()).toContain('Máy chủ chưa nhận câu trả lời này:');
    expect(rejected.findAll('[lang="en"]').map((p) => p.text())).toEqual(['cohort must be a cohort of the program']);
  });

  it('keeps the answers when saving fails for another reason', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(onboarding({ finished: false }), { 'PUT /users/me/onboarding': status(503) });
    await chooseOption(w.get('#onboarding-graduation'), 'HK1 2028–2029');
    await next(w);
    expect(w.get('[data-test="save-failed"]').text()).toContain('Câu trả lời vẫn còn ở đây');
    expect(w.get('#onboarding-graduation').text()).toBe('HK1 2028–2029');
  });

  it('says the plan puts the internship course in the internship term, in both languages', async () => {
    const { w } = await render(onboarding({ finished: false }));
    await next(w);
    const hint = () => w.get('#onboarding-internship-hint').text();
    expect(hint()).toBe('Lộ trình xếp môn thực tập vào học kỳ này, có thể kèm môn khác.');
    useLocale().set('en');
    await nextTick();
    expect(hint()).toBe('Your plan puts the internship course in this term, possibly with other courses.');
  });

  it('lets the student leave and come back later (A7, A8)', async () => {
    const { w } = await render();
    expect(w.get('[data-test="later"]').attributes('href')).toBe('/');
  });

  it('shows an error and retries when the program list fails to load even if saved answers loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failPrograms = true;
    const { w, fetch } = await render(NOT_STARTED, {
      'GET /programs': () => (failPrograms ? status(500)() : Response.json({ programs: PROGRAMS })),
    });
    expect(w.find('form').exists()).toBe(false);
    expect(w.get('[role="alert"]').text()).toContain(ONBOARDING_MESSAGES.vi.loadFailed);

    failPrograms = false;
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(w.get('[data-test="program-APCS"]').text()).toContain('Chương trình Tiên tiến thử');
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/programs'))).toHaveLength(2);
  });

  it('waits for the program list before showing the wizard, and retries both loads after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let resolvePrograms!: (res: Response) => void;
    let failInitial = true;
    const fetch = mockApi({
      'GET /programs': () => (failInitial ? status(503)() : new Promise<Response>((resolve) => { resolvePrograms = resolve; })),
      'GET /users/me/onboarding': () => (failInitial ? status(503)() : Response.json(NOT_STARTED)),
    });
    const app = await setup('/onboarding', { onboarded: null });
    router = app.router;
    wrapper = mount(RouterView, { global: { plugins: [app.pinia, router] }, attachTo: document.body });
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain(ONBOARDING_MESSAGES.vi.loadFailed);

    failInitial = false;
    await wrapper.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain(ONBOARDING_MESSAGES.vi.loading);
    expect(wrapper.find('form').exists()).toBe(false);

    resolvePrograms(Response.json({ programs: PROGRAMS }));
    await flushPromises();
    expect(wrapper.get('[data-test="program-APCS"]').text()).toContain('Chương trình Tiên tiến thử');
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/programs')).length).toBeGreaterThanOrEqual(2);
  });

  it('names goal comboboxes via aria-label without wrapping labels or dangling error ids', async () => {
    const { w } = await render(onboarding({ finished: false, creditsPerTerm: null }));
    const grad = w.get('#onboarding-graduation');
    expect(grad.attributes('aria-label')).toBe(GOAL_MESSAGES.vi.graduation);
    expect(grad.element.closest('label')).toBeNull();
    expect(grad.attributes('aria-describedby')).toBe('onboarding-graduation-hint');

    await next(w);
    const credits = w.get('#onboarding-credits');
    const internship = w.get('#onboarding-internship');
    expect(credits.attributes('aria-describedby')).toBe('onboarding-credits-hint');
    expect(internship.attributes('aria-label')).toBe(GOAL_MESSAGES.vi.internship);
    expect(internship.element.closest('label')).toBeNull();
    expect(internship.attributes('aria-describedby')).toBe('onboarding-internship-hint');

    await credits.setValue('0');
    expect(credits.attributes('aria-describedby')).toBe('onboarding-credits-hint onboarding-credits-error');
  });
});
