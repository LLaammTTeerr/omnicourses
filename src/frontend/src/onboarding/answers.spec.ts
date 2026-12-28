import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { effectScope, type EffectScope } from 'vue';
import type { Program } from '../curriculum/api.js';
import { useLocale } from '../locale.js';
import { hung, mockApi, status } from '../testing/fetch.js';
import { SESSION_ACCOUNT_KEY, SESSION_STORAGE_KEY, useAuth } from '../auth/store.js';
import { user } from '../auth/testing/fixtures.js';
import { signedInPinia } from '../testing/signed-in.js';
import { NOT_STARTED, type Onboarding } from './api.js';
import { byField } from '../api.js';
import { ANSWER_FIELDS, creditsProblem, goalAnswers, goalDraft, goalTermChoices, programChoices, resumeStep, useAnswerForm } from './answers.js';
import { useOnboarding } from './store.js';
import { onboarding } from './testing/fixtures.js';

const program = (code: string, cohortYears: number[], offeredCohortYears: number[] = []): Program => ({
  code,
  nameVi: `Chương trình ${code}`,
  nameEn: null,
  faculty: null,
  trainingType: null,
  cohortYears,
  offeredCohortYears,
});

describe('creditsProblem (UC-01 §7: 1 or more, no upper limit)', () => {
  it.each(['', '  ', '1', '18', '40', '2147483647'])('accepts %j', (text) => {
    expect(creditsProblem(text)).toBeNull();
  });

  it.each(['0', '-1', '2.5', '1e2', 'abc', '18 TC'])('refuses %j', (text) => {
    expect(creditsProblem(text)).toBe('whole');
  });

  it('refuses a number too large to store', () => {
    expect(creditsProblem('2147483648')).toBe('tooLarge');
  });
});

describe('goalDraft and goalAnswers', () => {
  it('round-trips every kind of answer', () => {
    for (const answers of [
      onboarding(),
      onboarding({ targetGraduationTerm: null, creditsPerTerm: null, internshipTerm: null }),
      onboarding({ internshipTerm: { year: 2027, number: 3 }, creditsPerTerm: 40 }),
    ]) {
      const { targetGraduationTerm, creditsPerTerm, internshipTerm } = answers;
      expect(goalAnswers(goalDraft(answers))).toEqual({ targetGraduationTerm, creditsPerTerm, internshipTerm });
    }
  });

  it('leaves the goal fields empty when nothing was answered', () => {
    expect(goalDraft(NOT_STARTED)).toEqual({ graduation: '', credits: '', internship: '' });
  });

  it('reads credits of only spaces as not answered', () => {
    expect(goalAnswers({ graduation: '', credits: '   ', internship: '' }).creditsPerTerm).toBeNull();
  });

  it('keeps "none planned" apart from not answered', () => {
    expect(goalAnswers({ graduation: '', credits: '', internship: 'none' }).internshipTerm).toBe('none');
    expect(goalAnswers({ graduation: '', credits: '', internship: '' }).internshipTerm).toBeNull();
    expect(goalAnswers({ graduation: '', credits: ' 18 ', internship: '' }).creditsPerTerm).toBe(18);
  });
});

describe('goalTermChoices', () => {
  it('keeps a saved term the window has passed, first', () => {
    const now = new Date('2026-11-09T03:00:00Z');
    const choices = goalTermChoices([{ year: 2025, number: 2 }, null], now);
    expect(choices[0]).toEqual({ year: 2025, number: 2 });
    expect(choices[1]).toEqual({ year: 2026, number: 1 });
    expect(goalTermChoices([{ year: 2026, number: 1 }], now)).toHaveLength(goalTermChoices([], now).length);
  });
});

describe('programChoices', () => {
  it('offers each program with the cohorts the data offers, first, and lists the rest as not offered (A7, #427)', () => {
    const choices = programChoices([program('CLCZZ', [2025]), program('APCS', [2023, 2024, 2025, 2026], [2024, 2025, 2026])]);
    expect(choices.map(({ code, cohorts, offered }) => ({ code, cohorts, offered }))).toEqual([
      { code: 'APCS', cohorts: [2024, 2025, 2026], offered: true },
      { code: 'CLCZZ', cohorts: [], offered: false },
    ]);
  });

  it('offers no program when the data offers no cohort', () => {
    expect(programChoices([program('APCS', [2024, 2025])]).map(({ offered }) => offered)).toEqual([false]);
  });
});

describe('resumeStep (UC-01 A8)', () => {
  it('resumes at the first unanswered step', () => {
    expect(resumeStep(NOT_STARTED)).toBe('program');
    expect(resumeStep({ ...NOT_STARTED, program: 'APCS' })).toBe('cohort');
    expect(resumeStep(onboarding({ finished: false }))).toBe('graduation');
  });
});

describe('byField with the answer fields', () => {
  it('files each API message under the answer it names', () => {
    expect(
      byField(['creditsPerTerm must be a whole number of 1 or more', 'targetGraduationTerm must be from 2026–2027 term 1 (the current term) to 2034–2035 term 3', 'something else'], ANSWER_FIELDS).fields,
    ).toEqual({
      creditsPerTerm: ['creditsPerTerm must be a whole number of 1 or more'],
      targetGraduationTerm: ['targetGraduationTerm must be from 2026–2027 term 1 (the current term) to 2034–2035 term 3'],
    });
  });
});

describe('useAnswerForm', () => {
  const ANSWERS = 'GET /users/me/onboarding';
  const PROGRAMS = 'GET /programs';
  const SAVE = 'PUT /users/me/onboarding';
  const NAMED = { ...program('APCS', [2024], [2024]), nameEn: 'Advanced Program (test)' };
  const UNNAMED = program('ZZCLC', [2025], [2025]);
  const invalid = (...message: string[]) => status(400, { statusCode: 400, code: 'validation_failed', message });
  let scope: EffectScope;

  beforeEach(() => {
    signedInPinia();
    scope = effectScope();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    scope.stop();
  });

  async function form(routes: Record<string, unknown> = {}, onLoaded: (answers: Onboarding) => void = () => {}) {
    const fetch = mockApi({ [ANSWERS]: NOT_STARTED, [PROGRAMS]: { programs: [NAMED, UNNAMED] }, [SAVE]: (init: RequestInit) => new Response(init.body), ...routes });
    const answers = scope.run(() => useAnswerForm(onLoaded))!;
    await flushPromises();
    return { answers, programLoads: () => fetch.mock.calls.filter(([url, init]) => String(url).endsWith('/programs') && (init?.method ?? 'GET') === 'GET').length };
  }

  it('fills from the API, not from the saved account, while a reloaded session is unconfirmed', async () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
    sessionStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ user: user(), onboarding: onboarding({ cohort: 2024 }) }));
    setActivePinia(createPinia());
    onTestFinished(() => useAuth().clear());
    await useAuth().start();

    const { answers } = await form({ [ANSWERS]: onboarding({ cohort: 2025 }) });
    expect(answers.cohort.value).toBe(2025);
    answers.goal.credits = '20';
    await answers.save(true);
    expect(useOnboarding().answers).toMatchObject({ cohort: 2025, creditsPerTerm: 20 });
  });

  it('fills from the answers the session brought once the API has confirmed it, without asking again', async () => {
    const fetch = mockApi({ [PROGRAMS]: { programs: [NAMED] } });
    useOnboarding().seed(user().id, onboarding());
    const filled = scope.run(() => useAnswerForm())!;
    await flushPromises();
    expect(filled.status.value).toBe('loaded');
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([expect.stringMatching(/\/programs$/)]);
  });

  it('offers no program before the programs load', async () => {
    const { answers } = await form({ [PROGRAMS]: (init: RequestInit) => hung(init) });
    expect(answers.choices.value).toEqual([]);
  });

  it('offers the cohorts of the chosen program only, and none before a program is chosen', async () => {
    const { answers } = await form();
    expect(answers.cohorts.value).toEqual([]);
    answers.program.value = NAMED.code;
    expect(answers.cohorts.value).toEqual(NAMED.offeredCohortYears);
  });

  it('names a program in English when the student reads English, in Vietnamese otherwise', async () => {
    const { answers } = await form();
    const [named, unnamed] = answers.choices.value;
    expect(answers.programName(named!)).toBe(NAMED.nameVi);
    useLocale().set('en');
    expect(answers.programName(named!)).toBe(NAMED.nameEn);
    expect(answers.programName(unnamed!)).toBe(UNNAMED.nameVi);
  });

  it('is loading while the answers load', async () => {
    expect((await form({ [ANSWERS]: (init: RequestInit) => hung(init) })).answers.status.value).toBe('loading');
  });

  it('has failed when the answers fail, though the programs loaded', async () => {
    expect((await form({ [ANSWERS]: status(500) })).answers.status.value).toBe('failed');
  });

  it('is loaded once the answers and the programs are', async () => {
    expect((await form()).answers.status.value).toBe('loaded');
  });

  it('loads again only what failed', async () => {
    const onLoaded = vi.fn();
    const { answers, programLoads } = await form({ [PROGRAMS]: status(500) }, onLoaded);
    await answers.reload();
    expect(onLoaded).toHaveBeenCalledTimes(1);
    expect(programLoads()).toBe(2);
  });

  it('loads the answers again without the programs when only the answers failed', async () => {
    const { answers, programLoads } = await form({ [ANSWERS]: status(500) });
    await answers.reload();
    expect(programLoads()).toBe(1);
  });

  it('loads both again when nothing failed', async () => {
    const onLoaded = vi.fn();
    const { answers, programLoads } = await form({}, onLoaded);
    await answers.reload();
    expect(onLoaded).toHaveBeenCalledTimes(2);
    expect(programLoads()).toBe(2);
  });

  it('says it is saving only while a save is in flight', async () => {
    const { answers } = await form({ [SAVE]: (init: RequestInit) => hung(init) });
    expect(answers.saving.value).toBe(false);
    void answers.save(false);
    expect(answers.saving.value).toBe(true);
  });

  it('says a save failed only after one did', async () => {
    const { answers } = await form({ [SAVE]: status(500) });
    expect(answers.saveFailed.value).toBe(false);
    expect(await answers.save(false)).toBe(false);
    expect(answers.saveFailed.value).toBe(true);
  });

  it('does not say a save failed when the student was signed out', async () => {
    const { answers } = await form({ [SAVE]: status(401) });
    expect(await answers.save(false)).toBe(false);
    expect(answers.saveFailed.value).toBe(false);
  });

  it('clears a failed save once the next one goes through', async () => {
    let failing = true;
    const { answers } = await form({ [SAVE]: (init: RequestInit) => (failing ? new Response(null, { status: 500 }) : new Response(init.body)) });
    await answers.save(false);
    failing = false;
    expect(await answers.save(true)).toBe(true);
    expect(answers.saveFailed.value).toBe(false);
  });

  it('shows the API messages about the program, the cohort and finishing apart from the goal fields', async () => {
    const PROGRAM_ERROR = 'program must be one of the offered programs';
    const COHORT_ERROR = 'cohort must be an offered cohort';
    const FINISHED_ERROR = 'finished must be a boolean';
    let answer = invalid(PROGRAM_ERROR, FINISHED_ERROR);
    const { answers } = await form({ [SAVE]: () => answer() });
    await answers.save(false);
    expect(answers.otherErrors.value).toEqual([PROGRAM_ERROR, FINISHED_ERROR]);
    answer = invalid(COHORT_ERROR);
    await answers.save(false);
    expect(answers.otherErrors.value).toEqual([COHORT_ERROR]);
  });
});
