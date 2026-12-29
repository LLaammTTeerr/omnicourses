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
const picked = (w: VueWrapper, choice: string) => (w.get(`[data-test="${choice}"] input`).element as HTMLInputElement).checked;
const next = async (w: VueWrapper) => {
  await w.get('form').trigger('submit');
  await flushPromises();
};
const puts = (fetch: ReturnType<typeof mockApi>) => fetch.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([, init]) => sentBody(init));

beforeAll(() => warmRoutes('transcript', 'home'));

describe('OnboardingView (UC-01 steps 6–9)', () => {
  it('offers only the programs of this release, and says why another cannot be picked (A7)', async () => {
    const { w } = await render();
    expect(eyebrow(w)).toBe('Bước 1 / 4');
    expect(w.get('h1').text()).toBe(ONBOARDING_MESSAGES.vi.headings.program);
    const apcs = w.get('[data-test="program-APCS"]');
    expect(apcs.text()).toContain('Chương trình Tiên tiến thử');
    expect(w.find('[data-test="program-ZZCLC"]').exists()).toBe(false);
    expect(w.find('[data-test="not-offered"]').exists()).toBe(false);

    await next(w);
    expect(w.get('[role="alert"]').text()).toBe(ONBOARDING_MESSAGES.vi.pickProgram);
    expect(eyebrow(w)).toBe('Bước 1 / 4');

    await w.get('[data-test="not-listed-choice"]').trigger('click');
    const other = w.get('[data-test="not-offered"]');
    expect(other.get('summary').text()).toBe('1 chương trình chưa hỗ trợ');
    expect(other.text()).toContain('Chương trình thử chưa hỗ trợ · ZZCLC');
  });

  it('says no program is open yet when no cohort is offered at all, instead of an empty list (#480)', async () => {
    const { w } = await render(NOT_STARTED, { 'GET /programs': { programs: [PROGRAMS[1]] } });
    expect(w.findAll('[data-test^="program-"] input')).toEqual([]);
    expect(w.get('[data-test="program-note"]').text()).toBe(ONBOARDING_MESSAGES.vi.noProgramOffered);
    expect(w.get('[data-test="not-offered"]').text()).toContain('Chương trình thử chưa hỗ trợ · ZZCLC');
  });

  it('offers another program as one more option of the program question, in both languages (#115)', async () => {
    const { w } = await render();
    const choice = w.get('[role="radiogroup"] [data-test="not-listed-choice"]');
    expect(choice.text()).toBe(ONBOARDING_MESSAGES.vi.programNotListed);
    expect(picked(w, 'not-listed-choice')).toBe(false);
    useLocale().set('en');
    await nextTick();
    expect(choice.text()).toBe('Another program');
  });

  it('says only the listed programs are supported, gives a way out and saves nothing when the program is not listed (A7, #115)', async () => {
    const { w, fetch } = await render();
    const regions = statusRegions(w);
    await w.get('[data-test="not-listed-choice"]').trigger('click');
    expect(picked(w, 'not-listed-choice')).toBe(true);
    const note = w.get('[data-test="not-listed"]');
    expect(regions).toContain(statusRegionOf(note));
    expect(note.text()).toBe(ONBOARDING_MESSAGES.vi.notListedNote);
    expect(w.findAll('.wizard-nav > *').map((action) => action.text())).toEqual([ONBOARDING_MESSAGES.vi.signOut, ONBOARDING_MESSAGES.vi.guides]);
    expect(w.get('[data-test="way-out"]').attributes('href')).toBe('/guides');
    expect(w.find('button[type="submit"]').exists()).toBe(false);
    expect(puts(fetch)).toEqual([]);
    expect(router.currentRoute.value.name).toBe('onboarding');
  });

  it.each([
    ['vi', 'Năm khác', 'OmniCourse chưa hỗ trợ khóa của bạn.'],
    ['en', 'Another year', 'OmniCourse does not have your year yet.'],
  ] as const)('gives a student of another year a way out that saves nothing, in %s', async (lang, choice, reason) => {
    const { w, fetch } = await render(onboarding({ cohort: null, finished: false }));
    useLocale().set(lang);
    await nextTick();
    expect(eyebrow(w)).toContain('2');
    const other = w.get('[role="radiogroup"] [data-test="year-not-listed-choice"]');
    expect(other.text()).toBe(choice);
    await w.get('[data-test="cohort-2024"]').trigger('click');
    await other.trigger('click');
    expect(picked(w, 'year-not-listed-choice')).toBe(true);
    expect(picked(w, 'cohort-2024')).toBe(false);
    const wayOut = w.get('[data-test="not-listed"]');
    expect(statusRegions(w)).toContain(statusRegionOf(wayOut));
    expect(wayOut.get('[data-test="program-note"]').text()).toBe(reason);
    expect(wayOut.get('[data-test="sign-out"]').text()).toBe(ONBOARDING_MESSAGES[lang].signOut);
    expect(w.get('[data-test="way-out"]').attributes('href')).toBe('/guides');
    expect(w.find('button[type="submit"]').exists()).toBe(false);
    expect(w.findAll('.wizard-nav > *').map((action) => action.text())).toEqual([ONBOARDING_MESSAGES[lang].back, ONBOARDING_MESSAGES[lang].guides]);
    await next(w);
    expect(puts(fetch)).toEqual([]);
    expect(eyebrow(w)).toContain('2');
  });

  it('goes on as usual when a listed year is picked after "another year"', async () => {
    const { w, fetch } = await render(onboarding({ cohort: 2024, finished: false, targetGraduationTerm: null }));
    await w.get('[data-test="back"]').trigger('click');
    await w.get('[data-test="year-not-listed-choice"]').trigger('click');
    expect(picked(w, 'cohort-2024')).toBe(false);
    await w.get('[data-test="cohort-2025"]').trigger('click');
    expect(picked(w, 'year-not-listed-choice')).toBe(false);
    expect(w.find('[data-test="not-listed"]').exists()).toBe(false);
    await next(w);
    expect(puts(fetch)).toEqual([expect.objectContaining({ program: 'APCS', cohort: 2025 })]);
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
    expect(picked(w, 'not-listed-choice')).toBe(false);
    expect(w.find('[data-test="not-listed"]').exists()).toBe(false);
    await next(w);
    await w.get('[data-test="cohort-2024"]').trigger('click');
    await next(w);
    expect(puts(fetch)).toEqual([{ ...NOT_STARTED, program: 'APCS', cohort: 2024 }]);
  });

  it('sends a refused answer about the internship to the step that asks for it, and shakes the form (400)', async () => {
    const { w } = await render(onboarding({ finished: false }), {
      'PUT /users/me/onboarding': status(400, { statusCode: 400, code: 'validation_failed', message: ['internshipTerm must be a term of the plan'] }),
    });
    await next(w);
    expect(eyebrow(w)).toBe('Bước 3 / 4');
    expect(w.get('#onboarding-internship-error').text()).toContain('internshipTerm must be');
    expect(w.get('form').classes('shake')).toBe(true);
  });

  it('keeps every answer when the student goes back and forward', async () => {
    const { w } = await render(onboarding({ finished: false, creditsPerTerm: 18 }));
    await w.get('.wizard-nav button[type="button"]').trigger('click');
    expect(picked(w, 'cohort-2024')).toBe(true);
    await w.get('.wizard-nav button[type="button"]').trigger('click');
    expect(picked(w, 'program-APCS')).toBe(true);
    expect(w.find('.wizard-nav button[type="button"]').exists()).toBe(false);
    for (const _step of ['cohort', 'graduation', 'load']) await next(w);
    expect((w.get('#onboarding-credits').element as HTMLInputElement).value).toBe('18');
  });

  it('forgets "another year" when the student goes back to the program', async () => {
    const { w } = await render(onboarding({ cohort: null, finished: false }));
    await w.get('[data-test="year-not-listed-choice"]').trigger('click');
    await w.get('[data-test="back"]').trigger('click');
    await flushPromises();
    expect(picked(w, 'not-listed-choice')).toBe(false);
    expect(picked(w, 'program-APCS')).toBe(true);
    expect(w.find('button[type="submit"]').exists()).toBe(true);
    await next(w);
    expect(picked(w, 'year-not-listed-choice')).toBe(false);
    expect(w.find('[data-test="not-listed"]').exists()).toBe(false);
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
    expect(picked(w, 'program-APCS')).toBe(true);
    await next(w);

    expect(w.findAll('[data-test^="cohort-"]').map((b) => b.text())).toEqual(['2024', '2025']);
    expect(document.activeElement).toBe(w.get('h1').element);
    await w.get('[data-test="cohort-2025"]').trigger('click');
    await next(w);
    expect(puts(fetch)).toEqual([{ ...NOT_STARTED, program: 'APCS', cohort: 2025 }]);

    expect(eyebrow(w)).toBe('Bước 3 / 4');
    await chooseOption(w.get('#onboarding-graduation'), 'HK2 2027–2028');
    await chooseOption(w.get('#onboarding-internship'), 'Không thực tập');
    await next(w);

    expect(eyebrow(w)).toBe('Bước 4 / 4');
    await w.get('#onboarding-credits').setValue('40');
    expect(w.get('button[type="submit"]').text()).toBe(ONBOARDING_MESSAGES.vi.finish);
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
    expect(eyebrow(w)).toBe('Bước 3 / 4');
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
    expect(eyebrow(w)).toBe('Bước 4 / 4');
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
    expect(w.get('button[type="submit"]').attributes('aria-disabled')).toBe('true');
    await next(w);
    expect(fetch.mock.calls.filter(([url, init]) => String(url).endsWith('/users/me/onboarding') && (init?.method ?? 'GET') === 'GET')).toHaveLength(1);
    expect(puts(fetch)).toEqual([]);
    await chooseOption(w.get('#onboarding-graduation'), 'HK1 2028–2029');
    answer(Response.json(saved));
    await flushPromises();
    expect(puts(fetch)).toEqual([saved]);
    expect(eyebrow(w)).toBe('Bước 4 / 4');
  });

  it('resumes at the first unanswered step (A8)', async () => {
    const { w } = await render(onboarding({ finished: false, targetGraduationTerm: null }));
    expect(eyebrow(w)).toBe('Bước 3 / 4');
  });

  it('returns to the question that was left when Back is pressed during its save', async () => {
    let answer!: (response: Response) => void;
    const saved = onboarding({ finished: false, targetGraduationTerm: null });
    const { w } = await render(saved, { 'PUT /users/me/onboarding': () => new Promise<Response>((resolve) => (answer = resolve)) });
    await next(w);
    await w.get('.wizard-nav button[type="button"]').trigger('click');
    expect(eyebrow(w)).toBe('Bước 2 / 4');
    answer(Response.json(saved));
    await flushPromises();
    expect(eyebrow(w)).toBe('Bước 3 / 4');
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
    expect(eyebrow(w)).toBe('Bước 3 / 4');
    await next(w);
    expect(eyebrow(w)).toBe('Bước 4 / 4');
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
    expect(rejected.text()).toContain(ONBOARDING_MESSAGES.vi.rejected);
    expect(rejected.findAll('[lang="en"]').map((p) => p.text())).toEqual(['cohort must be a cohort of the program']);
  });

  it('keeps the answers when saving fails for another reason', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(onboarding({ finished: false }), { 'PUT /users/me/onboarding': status(503) });
    await chooseOption(w.get('#onboarding-graduation'), 'HK1 2028–2029');
    await next(w);
    expect(w.get('[data-test="save-failed"]').text()).toBe(ONBOARDING_MESSAGES.vi.saveFailed);
    expect(w.get('#onboarding-graduation').text()).toBe('HK1 2028–2029');
  });

  it('says the plan puts the internship course in the internship term, in both languages', async () => {
    const { w } = await render(onboarding({ finished: false }));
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
    expect(wrapper.find('[data-test="skeleton"]').exists()).toBe(true);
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
    expect(grad.attributes('aria-describedby')).toBeUndefined();
    const internship = w.get('#onboarding-internship');
    expect(internship.attributes('aria-label')).toBe(GOAL_MESSAGES.vi.internship);
    expect(internship.element.closest('label')).toBeNull();
    expect(internship.attributes('aria-describedby')).toBe('onboarding-internship-hint');

    await next(w);
    const credits = w.get('#onboarding-credits');
    expect(w.get('label[for="onboarding-credits"]').text()).toBe(GOAL_MESSAGES.vi.credits);
    expect(credits.attributes('aria-describedby')).toBeUndefined();

    await credits.setValue('0');
    expect(credits.attributes('aria-describedby')).toBe('onboarding-credits-error');
  });
});
