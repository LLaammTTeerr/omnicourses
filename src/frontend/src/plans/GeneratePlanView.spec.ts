import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouterView } from 'vue-router';
import { degreeAudit } from '../audit/testing/fixtures.js';
import { useLocale } from '../locale.js';
import { GOAL_MESSAGES } from '../onboarding/messages.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { termKey, termName, goalTerms } from '../terms.js';
import { hung, mockApi, restoreMocksAfterCheckingCalls, sentBody, status } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import { GENERATOR_UNAVAILABLE_CODES, type GeneratedPlan } from './api.js';
import { nextTerm } from './board.js';
import { GENERATOR_MESSAGES } from './generator-messages.js';
import { PLANNER_MESSAGES } from './messages.js';
import { setLocked } from './lock.js';
import { readLastPlan } from './last-plan.js';
import { CORE_GROUP, CURRICULUM, ELECTIVE_GROUP, PLAN_ID, course, issue, plan, report } from './testing/fixtures.js';

const TARGET = goalTerms()[0]!;
const ESTIMATE = nextTerm(nextTerm(TARGET));
const CITATION = 'QĐ thử Điều 1';
const SLOT = { kind: 'slot', courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 3 } as const;
const { planId: _planId, ...check } = report({
  terms: [{ term: ESTIMATE, kind: 'main', credits: 7, caps: { min: 14, max: 24 } }],
  issues: [
    issue({ code: 'load_below_minimum', kind: 'flag', term: ESTIMATE, credits: 7, limit: 14 }),
    issue({ code: 'requirement_not_covered', kind: 'violation', requirementGroupId: ELECTIVE_GROUP, credits: 3, limit: 6 }),
    issue({ code: 'offering_terms_not_recorded', kind: 'unknown', courseCode: 'ZZ101', term: ESTIMATE }),
  ],
  coverage: {
    groups: [
      { id: CORE_GROUP, name: 'Nhóm bắt buộc thử', nameEn: null, kind: 'compulsory', requiredCredits: 4, credits: 4, remainingCredits: 0, met: true },
      { id: ELECTIVE_GROUP, name: 'Nhóm tự chọn thử', nameEn: null, kind: 'elective', requiredCredits: 6, credits: 3, remainingCredits: 3, met: false },
    ],
    combinedMinimums: [], totalRequired: 10, totalCredits: 7, totalRemaining: 3, graduation: 'not_yet',
  },
});
const GENERATED: GeneratedPlan = {
  programCode: 'APCS', cohortYear: 2024,
  terms: [{
    term: ESTIMATE,
    placements: [
      { ...course('ZZ101'), reason: { code: 'compulsory', courseCode: null, term: null, requirementGroupId: CORE_GROUP } },
      { ...SLOT, reason: { code: 'group_slot', courseCode: null, term: null, requirementGroupId: ELECTIVE_GROUP } },
    ],
  }],
  check,
  leftOut: [{ courseCode: 'ZZ102', requirementGroupId: null, reason: { code: 'already_passed', courseCode: null, term: null, requirementGroupId: null } }],
  estimatedGraduationTerm: ESTIMATE,
  goalNotMet: [{ code: 'target_not_reachable', term: TARGET, limit: 18, citation: CITATION, courseCodes: ['ZZ101'] }],
  emptyTerms: [],
};
const SAVED_TERMS = [{ term: ESTIMATE, placements: [course('ZZ101'), SLOT] }];
const FORM = 'form.generator-form';
const GENERATE = 'POST /plans/generate';
const CURRICULUM_GET = 'GET /programs/APCS/curricula/2024';
const PLAN_GET = `GET /plans/${PLAN_ID}`;
const PLACEMENTS_PUT = `PUT /plans/${PLAN_ID}/placements`;
const labels = GENERATOR_MESSAGES.vi;
let wrapper: VueWrapper | undefined;

async function render(routes: Record<string, unknown> = {}, path = '/plans/new') {
  const fetch = mockApi({
    'GET /users/me/onboarding': onboarding({ targetGraduationTerm: TARGET }),
    'GET /users/me/audit': degreeAudit({ terms: [] }),
    [GENERATE]: GENERATED,
    [CURRICULUM_GET]: CURRICULUM,
    ...routes,
  });
  const { pinia, router } = await setup(path, { onboarded: null });
  wrapper = mount(RouterView, { global: { plugins: [pinia, router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch, router };
}

async function generate(w: VueWrapper): Promise<void> {
  await w.get(FORM).trigger('submit');
  await flushPromises();
}

async function click(w: VueWrapper, label: string): Promise<void> {
  await w.findAll('button').find((button) => button.text() === label)!.trigger('click');
  await flushPromises();
}

const generationCalls = (fetch: ReturnType<typeof mockApi>) => fetch.mock.calls.filter(([url, init]) =>
  String(url).endsWith('/plans/generate') && init?.method === 'POST');

describe('GeneratePlanView (F6, UC-07)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    restoreMocksAfterCheckingCalls();
  });

  it('records the Save plan button as the opener even when the browser has not focused it (#408)', async () => {
    const { w } = await render();
    await generate(w);
    const trigger = w.findAll('button').find((button) => button.text() === labels.save)!;
    expect(document.activeElement).not.toBe(trigger.element);
    await trigger.trigger('click');

    expect(w.find('dialog[open]').exists()).toBe(true);
    expect(document.activeElement).toBe(trigger.element);
  });

  it('prefills the saved goal, warns about a missing transcript, and sends only the generator fields', async () => {
    const { w, fetch } = await render();
    expect(w.get('#generator-graduation').text()).toContain(termName(TARGET, 'vi'));
    expect((w.get('#generator-credits').element as HTMLInputElement).value).toBe('18');
    expect(w.get('#generator-internship').text()).toMatch(/Không/);
    expect(w.get('[data-test="generator-no-transcript"] a').attributes('href')).toBe('/transcript');

    await generate(w);
    expect(sentBody(generationCalls(fetch)[0]![1])).toEqual({
      targetGraduationTerm: TARGET, creditsPerTerm: 18, internshipTerm: 'none', coursesToTake: [], coursesToAvoid: [],
    });
  });

  it('explains that an expired graduation target was left blank without changing onboarding', async () => {
    const past = { year: TARGET.year - 1, number: TARGET.number };
    const { w, fetch } = await render({ 'GET /users/me/onboarding': onboarding({ targetGraduationTerm: past }) });
    expect(w.get('[data-test="generator-target-cleared"]').text()).toContain(termName(past, 'vi'));
    expect(w.get('#generator-graduation').text()).not.toContain(termName(past, 'vi'));
    await generate(w);
    expect(sentBody(generationCalls(fetch)[0]![1])).toMatchObject({ targetGraduationTerm: null });
  });

  it('retries loading onboarding before showing the form', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const answers = vi.fn().mockImplementationOnce(status(500)).mockImplementationOnce(status(500)).mockImplementation(() =>
      Response.json(onboarding({ targetGraduationTerm: TARGET })));
    const { w } = await render({ 'GET /users/me/onboarding': answers });
    const notice = w.get('[data-test="generator-load-failed"]');
    expect(notice.text()).toContain(labels.loadFailed);
    expect(notice.find('.load-failed button').exists()).toBe(true);
    expect(document.activeElement).toBe(notice.element);
    await click(w, labels.retry);
    expect(w.find(FORM).exists()).toBe(true);
    expect(answers).toHaveBeenCalledTimes(3);
  });

  it('shows validation on the right field, also reports form-level errors and focuses the invalid input', async () => {
    const { w } = await render({ [GENERATE]: status(400, {
      code: 'validation_failed',
      message: ['Outside the window', 'Unexpected field'],
      fieldErrors: [
        { field: 'targetGraduationTerm', rule: 'inGoalTermWindow', each: false, values: {}, message: 'Outside the window' },
        { field: 'extra', rule: 'whitelistValidation', each: false, values: {}, message: 'Unexpected field' },
      ],
    }) });
    await generate(w);
    expect(w.get('#generator-graduation-error').text()).toBe(labels.termWindow);
    expect(w.get('[data-test="generator-validation"]').text()).toContain(labels.invalid);
    expect(document.activeElement).toBe(w.get('#generator-graduation').element);
  });

  it('localizes the API’s credit error and updates it when the language changes', async () => {
    const { w } = await render({ [GENERATE]: status(400, {
      code: 'validation_failed',
      message: ['creditsPerTerm must be an integer'],
      fieldErrors: [{ field: 'creditsPerTerm', rule: 'isInt', each: false, values: {}, message: 'creditsPerTerm must be an integer' }],
    }) });
    await generate(w);
    expect(w.get('#generator-credits-error').text()).toBe(GOAL_MESSAGES.vi.creditsProblems.whole);
    useLocale().set('en');
    await flushPromises();
    expect(w.get('#generator-credits-error').text()).toBe(GOAL_MESSAGES.en.creditsProblems.whole);
  });

  it('keeps its Vietnamese field errors in the page’s language, not marked as English (400)', async () => {
    const { w } = await render({ [GENERATE]: status(400, {
      code: 'validation_failed',
      message: ['targetGraduationTerm must be a term or null', 'creditsPerTerm must not be greater than 2147483647', 'internshipTerm must be a term, "none" or null'],
      fieldErrors: [
        { field: 'targetGraduationTerm', rule: 'isObject', each: false, values: {}, message: 'targetGraduationTerm must be a term or null' },
        { field: 'creditsPerTerm', rule: 'max', each: false, values: {}, message: 'creditsPerTerm must not be greater than 2147483647' },
        { field: 'internshipTerm', rule: 'isObject', each: false, values: {}, message: 'internshipTerm must be a term, "none" or null' },
      ],
    }) });
    await generate(w);
    const errors = ['graduation', 'credits', 'internship'].map((field) => w.get(`#generator-${field}-error`));
    expect(errors.map((error) => error.text())).toEqual([labels.invalidTerm.graduation, labels.creditsProblems.tooLarge, labels.invalidTerm.internship]);
    expect(errors.map((error) => error.element.closest('[lang]')?.getAttribute('lang'))).toEqual(['vi', 'vi', 'vi']);
  });

  it('focuses a form error on a response without a matching input', async () => {
    const { w } = await render({ [GENERATE]: status(400, { code: 'unknown_course', message: 'Course not found' }) });
    await generate(w);
    const notice = w.get('[data-test="generator-validation"]');
    expect(notice.text()).toBe(labels.unknownCourse);
    expect(document.activeElement).toBe(notice.element);
  });

  it('keeps invalid credit input on the form without calling the generator', async () => {
    const { w, fetch } = await render();
    await w.get('#generator-credits').setValue('0');
    await generate(w);
    expect(w.get('#generator-credits').attributes('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(w.get('#generator-credits').element);
    expect(generationCalls(fetch)).toHaveLength(0);
  });

  it.each(GENERATOR_UNAVAILABLE_CODES)('shows %s and removes the submit form', async (code) => {
    const { w } = await render({ [GENERATE]: status(409, { code, message: 'Unavailable' }) });
    await generate(w);
    const notice = w.get(`[data-test="${code}"]`);
    expect(notice.text()).toContain(labels.unavailable[code]);
    expect(document.activeElement).toBe(notice.element);
    expect(w.find(FORM).exists()).toBe(false);
    if (code === 'onboarding_required') expect(w.get(`[data-test="${code}"] a`).attributes('href')).toBe('/onboarding');
  });

  it('retries a server failure with the current goal and keeps form inputs when changing the goal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const respond = vi.fn().mockImplementationOnce(status(500)).mockImplementation(() => Response.json(GENERATED));
    const { w, fetch } = await render({ [GENERATE]: respond });
    await generate(w);
    const notice = w.get('[data-test="generator-failed"]');
    expect(notice.text()).toContain(labels.failed);
    expect(document.activeElement).toBe(notice.element);
    await w.get('#generator-credits').setValue('0');
    await click(w, labels.retry);
    expect(generationCalls(fetch)).toHaveLength(1);
    expect(document.activeElement).toBe(w.get('#generator-credits').element);
    await w.get('#generator-credits').setValue('21');
    await click(w, labels.retry);
    expect(w.find('[data-test="generated-preview"]').exists()).toBe(true);
    const [first, retry] = generationCalls(fetch);
    expect(sentBody(first![1])).toMatchObject({ creditsPerTerm: 18 });
    expect(sentBody(retry![1])).toEqual({ ...(sentBody(first![1]) as object), creditsPerTerm: 21 });
    await click(w, labels.changeGoal);
    expect((w.get('#generator-credits').element as HTMLInputElement).value).toBe('21');
    expect(w.find('[data-test="generated-preview"]').exists()).toBe(false);
  });

  it('renders the engine’s estimates, placements, caps, exclusions, unmet goals and every issue kind', async () => {
    const { w } = await render();
    await generate(w);
    const term = w.get(`[data-test="generated-term-${termKey(ESTIMATE)}"]`);
    expect(w.get('[data-test="estimated-graduation"]').text()).toContain(termName(ESTIMATE, 'vi'));
    expect(w.text()).toContain(labels.afterTarget(2));
    expect(term.get('.term-head').text()).toContain('7 / 24 tín chỉ · từ 14 đến 24 tín chỉ');
    expect(term.get('.cap [role="progressbar"]').attributes('aria-valuemax')).toBe('24');
    expect(term.findAll('[data-test="generated-placement"]').map((entry) => entry.text())).toEqual([
      expect.stringContaining('ZZ101'),
      expect.stringContaining('Dành 3 tín chỉ cho nhóm Nhóm tự chọn thử'),
    ]);
    expect(term.text()).toContain('Nhập môn thử');
    expect(term.get('[data-test="generated-placement"]').text()).not.toContain('phải đạt');
    expect(w.get('.figures').text()).toContain('7 tín chỉ mỗi học kỳ');
    expect(w.get('[data-test="generator-left-out"]').text()).toContain('ZZ102');
    expect(w.get('[data-test="unmet-goal"]').text()).toContain(CITATION);
    expect(w.get('[data-test="unmet-goal"]').text()).toContain('ZZ101');
    expect(w.findAll('[data-test="issue-text"]')).toHaveLength(2);
    expect(w.findAll('[data-test="issue-unknown"]')).toHaveLength(1);
    expect(w.get('[data-test="generator-verdict"]').text()).toContain('Chưa đủ để tốt nghiệp');
  });

  it('counts what needs attention beside Save, above the board, and takes the student to it', async () => {
    const { w } = await render();
    await generate(w);
    const attention = w.get('[data-test="generator-attention"]');
    const board = w.get('[data-test^="generated-term-"]').element;
    const leftOut = w.get('[data-test="generator-left-out"]').element;
    expect(attention.element.closest('header')?.textContent).toContain(labels.save);
    expect(attention.text()).toMatch(/^\d+ (cần sửa|nên xem lại)/);
    for (const above of [attention.element, leftOut]) expect(above.compareDocumentPosition(board) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await attention.trigger('click');
    expect(document.activeElement).toBe(w.get('[data-test="generator-verdict"]').element.closest('section')!.querySelector('h3'));
  });

  it('says which term the requested credits leave under the minimum, with the load the engine found there (#738)', async () => {
    const [load] = check.terms;
    const { w } = await render({ [GENERATE]: { ...GENERATED, goalNotMet: [{ code: 'credits_per_term_underloads_term', term: load!.term, limit: 9, citation: CITATION, courseCodes: [] }] } });
    await generate(w);
    const text = w.get('[data-test="unmet-goal"]').text();
    for (const part of [termName(load!.term, 'vi'), `chỉ có ${load!.credits} tín chỉ`, '9 tín chỉ', CITATION]) expect(text).toContain(part);
  });

  it.each(['vi', 'en'] as const)('shows in %s a main term the plan leaves empty, in its place among the terms, with the engine’s 0-credit load and flag (#739)', async (lang) => {
    const EMPTY = nextTerm(ESTIMATE);
    const LAST = nextTerm(EMPTY);
    const emptyFlag = issue({ code: 'load_below_minimum', kind: 'flag', term: EMPTY, credits: 0, limit: 14 });
    const generated: GeneratedPlan = {
      ...GENERATED,
      terms: [...GENERATED.terms, { term: LAST, placements: [{ ...course('ZZ103'), reason: { code: 'compulsory', courseCode: null, term: null, requirementGroupId: CORE_GROUP } }] }],
      emptyTerms: [EMPTY],
      check: {
        ...check,
        terms: [...check.terms, { term: EMPTY, kind: 'main', credits: 0, caps: { min: 14, max: 24 } }, { term: LAST, kind: 'main', credits: 4, caps: { min: 14, max: 24 } }],
        issues: [...check.issues, emptyFlag],
      },
    };
    useLocale().set(lang);
    const { w } = await render({ [GENERATE]: generated });
    await generate(w);
    const text = GENERATOR_MESSAGES[lang];
    const rows = w.findAll('[data-test^="generated-term-"]').map((row) => row.attributes('data-test'));
    expect(rows).toEqual([ESTIMATE, EMPTY, LAST].map((term) => `generated-term-${termKey(term)}`));
    const empty = w.get(`[data-test="generated-term-${termKey(EMPTY)}"]`);
    expect(empty.get('.term-head').text()).toContain(PLANNER_MESSAGES[lang].caps(14, 24));
    expect(empty.get('[data-test="empty-term"]').text()).toBe(PLANNER_MESSAGES[lang].emptyTerm);
    expect(empty.findAll('[data-test="generated-placement"]')).toHaveLength(0);
    expect(w.get('[data-test="empty-terms"]').text()).toBe(text.emptyTerms([termName(EMPTY, lang)]));
    expect(w.findAll('[data-test="issue-text"]').map((entry) => entry.text())).toContain(PLANNER_MESSAGES[lang].issue.load_below_minimum(emptyFlag, { requirementName: () => null }));
  });

  it('still shows course codes without curriculum titles and handles a null graduation estimate', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ [CURRICULUM_GET]: status(404), [GENERATE]: { ...GENERATED, estimatedGraduationTerm: null } });
    await generate(w);
    expect(w.get('[data-test="estimated-graduation"]').text()).toBe(labels.noGraduation);
    const placement = w.get('[data-test="generated-placement"]');
    expect(placement.text()).toContain('ZZ101');
    expect(placement.text()).not.toContain('Nhập môn thử');
  });

  it('cancels an in-flight request without losing what the student entered', async () => {
    const { w, fetch } = await render({ [GENERATE]: hung });
    await w.get('#generator-credits').setValue('22');
    const regions = statusRegions(w);
    await generate(w);
    const planning = w.get('[data-test="generator-planning"]');
    expect(planning.attributes('aria-busy')).toBe('true');
    expect(regions).toContain(statusRegionOf(planning));
    expect(w.get('button[type="submit"]').attributes('aria-disabled')).toBe('true');
    const signal = generationCalls(fetch)[0]![1]!.signal!;
    await click(w, labels.cancel);
    expect(signal.aborted).toBe(true);
    expect(w.find('[data-test="generator-planning"]').exists()).toBe(false);
    expect(w.find('[data-test="generator-failed"]').exists()).toBe(false);
    expect((w.get('#generator-credits').element as HTMLInputElement).value).toBe('22');
  });

  it('discards the preview on navigation without saving the plan', async () => {
    const { w, fetch, router } = await render({ 'GET /plans': { plans: [] } });
    await generate(w);
    await router.push('/plans/all');
    await router.push('/plans/new');
    await flushPromises();
    expect(w.find(FORM).exists()).toBe(true);
    expect(fetch.mock.calls.some(([url, init]) => String(url).endsWith('/plans') && init?.method === 'POST')).toBe(false);
  });

  it('saves the named preview without reasons and opens the real editor route', async () => {
    const name = 'Lộ trình thử';
    const saved = plan(SAVED_TERMS, { name });
    const { w, fetch, router } = await render({
      'POST /plans': () => Response.json(saved, { status: 201 }),
      'GET /plans': { plans: [saved] },
      [`GET /plans/${PLAN_ID}`]: saved,
      [`GET /plans/${PLAN_ID}/issues`]: report(),
      'GET /users/me/transcript': { rows: [] },
    });
    await generate(w);
    await click(w, labels.save);
    const dialog = w.get('dialog[open]');
    expect((dialog.get('input').element as HTMLInputElement).value).toMatch(/^Lộ trình dự kiến /);
    await dialog.get('input').setValue(`  ${name}  `);
    await dialog.get('form').trigger('submit');
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(`/plans/${PLAN_ID}`));
    await flushPromises();
    const savedCall = fetch.mock.calls.find(([url, init]) => String(url).endsWith('/plans') && init?.method === 'POST');
    expect(sentBody(savedCall?.[1])).toEqual({ name, programCode: 'APCS', cohortYear: 2024, terms: SAVED_TERMS });
    expect(readLastPlan()).toBe(PLAN_ID);
    expect(w.get('h1').text()).toBe(name);
  });

  it('cannot save the same preview again while navigation to the saved editor is pending', async () => {
    const saved = plan(SAVED_TERMS);
    const save = vi.fn(() => Response.json(saved, { status: 201 }));
    const { w, router } = await render({
      'POST /plans': save,
      'GET /plans': { plans: [saved] },
      [`GET /plans/${PLAN_ID}`]: saved,
      [`GET /plans/${PLAN_ID}/issues`]: report(),
      'GET /users/me/transcript': { rows: [] },
    });
    let releaseNavigation = () => {};
    const navigation = new Promise<void>((resolve) => { releaseNavigation = resolve; });
    const enteredGuard = vi.fn(() => navigation);
    router.beforeResolve((to) => to.name === 'plan' ? enteredGuard() : undefined);

    try {
      await generate(w);
      await click(w, labels.save);
      await w.get('dialog[open] form').trigger('submit');
      await vi.waitFor(() => expect(enteredGuard).toHaveBeenCalledTimes(1));
      await flushPromises();

      const saveAgain = w.findAll('button').find((button) => button.text() === labels.save && button.attributes('disabled') === undefined);
      await saveAgain?.trigger('click');
      if (w.find('dialog[open] form').exists()) await w.get('dialog[open] form').trigger('submit');
      await flushPromises();
      expect(save).toHaveBeenCalledTimes(1);
    } finally {
      releaseNavigation();
      await flushPromises();
    }
    await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(`/plans/${PLAN_ID}`));
  });

  it('keeps the save dialog open and distinguishes plan limit from a generic save failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const save = vi.fn().mockImplementationOnce(status(400, { code: 'plan_limit_reached', message: 'Limit' })).mockImplementationOnce(status(500));
    const { w, router } = await render({ 'POST /plans': save });
    await generate(w);
    await click(w, labels.save);
    const dialog = w.get('dialog[open]');
    await dialog.get('form').trigger('submit');
    await flushPromises();
    const notice = dialog.get('[role="alert"]');
    expect(notice.text()).toBe(labels.planLimit);
    expect(document.activeElement).toBe(notice.element);
    await dialog.get('form').trigger('submit');
    await flushPromises();
    expect(dialog.get('[role="alert"]').text()).toBe(labels.saveFailed);
    expect(router.currentRoute.value.path).toBe('/plans/new');
  });

  it('still opens at its former address, with the plan it was asked to fill (one Plans entry)', async () => {
    const { w, router } = await render({ [PLAN_GET]: plan() }, `/plans/generate?plan=${PLAN_ID}`);
    expect(router.currentRoute.value.fullPath).toBe(`/plans/new?plan=${PLAN_ID}`);
    expect(w.get('[data-test="generator-back"]').attributes('href')).toBe(`/plans/${PLAN_ID}`);
  });

  describe('filling a plan the student already has', () => {
    const INTO = `/plans/new?plan=${PLAN_ID}`;
    const placed = plan([{ term: TARGET, placements: [course('ZZ201')] }]);
    const filled = plan(SAVED_TERMS, { updatedAt: '2026-11-03T03:00:00.000Z' });

    async function preview(target: ReturnType<typeof plan>, save: (init: RequestInit) => Response = () => Response.json(filled)) {
      const rendered = await render({
        [PLAN_GET]: target,
        [PLACEMENTS_PUT]: save,
        'GET /plans': { plans: [target] },
        [`GET /plans/${PLAN_ID}/issues`]: report(),
        'GET /users/me/transcript': { rows: [] },
      }, INTO);
      await generate(rendered.w);
      return rendered;
    }

    it('fills an empty plan at once and opens it', async () => {
      const sent: unknown[] = [];
      const { w, router } = await preview(plan(), (init) => {
        sent.push(sentBody(init));
        return Response.json(filled);
      });
      expect(w.get('[data-test="fill-plan"]').text()).toBe(labels.fill);
      await w.get('[data-test="fill-plan"]').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(`/plans/${PLAN_ID}`));
      await flushPromises();
      expect(sent).toEqual([{ terms: SAVED_TERMS, expectedUpdatedAt: plan().updatedAt }]);
    });

    it('asks before it replaces the courses of a plan, and keeps them on request', async () => {
      const save = vi.fn(() => Response.json(filled));
      const { w, router } = await preview(placed, save);
      await w.get('[data-test="fill-plan"]').trigger('click');
      const dialog = w.get('dialog[open]');
      expect(dialog.text()).toContain(labels.replaceBody(1));
      await dialog.findAll('button').find((button) => button.text() === labels.keepPlan)!.trigger('click');
      expect(save).not.toHaveBeenCalled();
      await w.get('[data-test="fill-plan"]').trigger('click');
      await w.get('[data-test="confirm-replace"]').trigger('click');
      await vi.waitFor(() => expect(router.currentRoute.value.path).toBe(`/plans/${PLAN_ID}`));
      await flushPromises();
      expect(save).toHaveBeenCalledTimes(1);
    });

    it('replaces nothing when the plan changed elsewhere, and says so', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { w, router } = await preview(placed, () => new Response(null, { status: 409 }));
      await w.get('[data-test="fill-plan"]').trigger('click');
      await w.get('[data-test="confirm-replace"]').trigger('click');
      await flushPromises();
      expect(w.get('dialog[open] [role="alert"]').text()).toBe(labels.targetChanged);
      expect(router.currentRoute.value.path).toBe('/plans/new');
    });

    it('offers only a new plan when the target is locked or follows another curriculum', async () => {
      setLocked(PLAN_ID, true);
      const locked = await preview(placed);
      expect(locked.w.find('[data-test="save-generated"]').text()).toBe(labels.saveAsNew);
      expect(locked.w.find('[data-test="fill-plan"]').exists()).toBe(false);
      locked.w.unmount();
      localStorage.clear();
      const other = await preview(plan([], { curriculum: { ...plan().curriculum, cohortYear: 2025 } }));
      expect(other.w.find('[data-test="save-generated"]').exists()).toBe(true);
      expect(other.w.find('[data-test="fill-plan"]').exists()).toBe(false);
    });
  });
});
