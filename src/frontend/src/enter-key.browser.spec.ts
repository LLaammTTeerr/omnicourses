import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { adminPrograms, CATALOG_MAINTAINER, NO_GRANTS, PROGRAM_ADMIN } from './admin/testing/fixtures.js';
import { CONSENTED, NOT_CONSENTED } from './advisor/testing/fixtures.js';
import App from './App.vue';
import { session } from './auth/testing/fixtures.js';
import { calendar } from './calendar/testing/fixtures.js';
import { NOT_STARTED } from './onboarding/api.js';
import { onboarding } from './onboarding/testing/fixtures.js';
import { CURRICULUM, listItem, PLAN_ID } from './plans/testing/fixtures.js';
import './styles.css';
import { mockApi, sentBody, status, writesOf } from './testing/fetch.js';
import { setup } from './testing/signed-in.js';

const PROGRAMS = {
  programs: [{ code: 'APCS', nameVi: 'Chương trình thử', nameEn: null, faculty: null, trainingType: 'advanced', cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }],
};
const SESSIONS = [
  session({ id: '00000000-0000-4000-8000-0000000000b1', current: true }),
  session({ id: '00000000-0000-4000-8000-0000000000b2', current: false }),
];
const TRANSCRIPT = { rows: [{ courseCode: 'ZZ101', courseName: 'Môn thử', credits: 3, result: 'pass', grade: null, term: { year: 2024, number: 1 } }] };
const PASTE = '2024-2025/1 | ZZ201 | Môn thử hai | 4 | 8.5';
const NO_AUDIT = status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' });

const ROUTES = {
  'GET /health': { status: 'ok', database: 'up' },
  'GET /programs': PROGRAMS,
  'GET /programs/APCS/curricula/2024': CURRICULUM,
  'GET /users/me/onboarding': onboarding(),
  'PUT /users/me/onboarding': (init: RequestInit) => Response.json(sentBody(init)),
  'GET /admin/grants': NO_GRANTS,
  'GET /notifications/unread-count': { unread: 0 },
  'GET /auth/sessions': SESSIONS,
  'GET /users/me/transcript': TRANSCRIPT,
  'GET /users/me/audit': NO_AUDIT,
  'GET /plans': { plans: [listItem()] },
  [`GET /plans/${PLAN_ID}/share`]: { share: null },
  'GET /advisor/consent': CONSENTED,
};

const FIELDS = 'input:not([type="file"], [type="hidden"], [readonly]), textarea';
const DESKTOP = 1280;
const HEIGHT = 900;

let wrapper: VueWrapper | undefined;

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  localStorage.clear();
  sessionStorage.clear();
});

async function show(path: string, routes: Record<string, unknown> = {}, options: Parameters<typeof setup>[1] = {}) {
  await page.viewport(DESKTOP, HEIGHT);
  const fetch = mockApi({ ...ROUTES, ...routes });
  const { pinia, router } = await setup(path, options);
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  return { fetch, router };
}

async function found<T extends Element = HTMLElement>(selector: string): Promise<T> {
  await expect.poll(() => document.querySelector(selector), { message: selector }).not.toBeNull();
  return document.querySelector<T>(selector)!;
}

function watchPresses(selector: string): () => number {
  let presses = 0;
  const count = (event: Event) => {
    if (!(event.target as Element).closest(selector)) return;
    presses += 1;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  window.addEventListener('click', count, true);
  onTestFinished(() => window.removeEventListener('click', count, true));
  return () => presses;
}

function restOn(dialog: string | null): void {
  if (dialog === null) (document.activeElement as HTMLElement | null)?.blur();
  else document.querySelector<HTMLElement>(dialog)!.focus();
}

function placeName(field: Element, index: number): string {
  const own = field.id || field.getAttribute('data-test') || String(index);
  return field.tagName === 'TEXTAREA' ? `textarea-${own}` : own;
}

async function enterAt(focus: () => void, presses: () => number): Promise<boolean> {
  const before = presses();
  focus();
  await userEvent.keyboard('{Enter}');
  return presses() > before;
}

const outsideTextBoxes = (ran: Record<string, boolean>) => Object.entries(ran).filter(([place]) => !place.startsWith('textarea'));
const misses = (ran: Record<string, boolean>) => outsideTextBoxes(ran).filter(([, pressed]) => !pressed);

async function matrix(button: string, dialog: string | null = null): Promise<Record<string, boolean>> {
  await found(button);
  await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
  const presses = watchPresses(button);
  const ran: Record<string, boolean> = { rest: await enterAt(() => restOn(dialog), presses) };
  const fields = [...(dialog ? document.querySelector(dialog)! : document.querySelector('main')!).querySelectorAll<HTMLElement>(FIELDS)].filter((field) => field.checkVisibility());
  for (const [index, field] of fields.entries()) ran[placeName(field, index)] = await enterAt(() => field.focus(), presses);
  return ran;
}

const SIGNED_OUT = { signedIn: false, onboarded: null };
const DIALOG = 'dialog[open]';
const SUBMIT = 'form button[type="submit"]';

describe('Enter starts the main action of a screen', () => {
  it('signs in', async () => {
    await show('/sign-in', {}, SIGNED_OUT);
    await found(SUBMIT);
    await expect.poll(() => document.activeElement?.id).toBe('sign-in-email');
    expect(await matrix(SUBMIT)).toEqual({ rest: true, 'sign-in-email': true, 'sign-in-password': true });
  });

  it('leaves the password eye its own Enter', async () => {
    await show('/sign-in', {}, SIGNED_OUT);
    const eye = await found<HTMLButtonElement>('.password-toggle');
    const presses = watchPresses(SUBMIT);
    eye.focus();
    await userEvent.keyboard('{Enter}');
    expect([eye.getAttribute('aria-pressed'), presses()]).toEqual(['true', 0]);
  });

  it('starts on the first empty field after moving between sign-in and sign-up', async () => {
    const { router } = await show('/sign-in', {}, SIGNED_OUT);
    await expect.poll(() => document.activeElement?.id).toBe('sign-in-email');
    await router.push('/sign-up');
    await expect.poll(() => document.activeElement?.id).toBe('sign-up-displayName');
  });

  it('starts on the first empty field when the page is opened again', async () => {
    await show('/sign-up', {}, SIGNED_OUT);
    await expect.poll(() => document.activeElement?.id).toBe('sign-up-displayName');
    expect(window.scrollY).toBe(0);
  });

  it('signs up', async () => {
    await show('/sign-up', {}, SIGNED_OUT);
    expect(await matrix(SUBMIT)).toEqual({ rest: true, 'sign-up-displayName': true, 'sign-up-email': true, 'sign-up-password': true, 'sign-up-consent': true });
  });

  it.each([
    ['the program step', NOT_STARTED, 0],
    ['the cohort step', { ...NOT_STARTED, program: 'APCS' }, 0],
    ['the graduation step', { ...NOT_STARTED, program: 'APCS', cohort: 2024 }, 0],
    ['the credits step', { ...NOT_STARTED, program: 'APCS', cohort: 2024 }, 1],
  ])('moves %s of onboarding forward', async (_step, answers, stepsAhead) => {
    await show('/onboarding', { 'GET /users/me/onboarding': answers }, { onboarded: answers });
    for (let step = 0; step < stepsAhead; step += 1) {
      (await found<HTMLButtonElement>('button.next')).click();
      await found('#onboarding-credits');
    }
    await expect.poll(() => document.querySelectorAll('.step-panel').length).toBe(1);
    const ran = await matrix('button.next');
    expect(misses(ran)).toEqual([]);
  });

  it('saves each Settings form from its own fields, and nothing from the page', async () => {
    await show('/settings');
    await found('#study form');
    await found('[data-test="sign-out-others"]');
    const presses = watchPresses('button:not([type="submit"])');
    expect(await enterAt(() => restOn(null), presses)).toBe(false);
    expect(await matrix('#profile button[type="submit"]')).toMatchObject({ rest: false, 'student-id': true, 'class-name': true });
    expect(await enterAt(() => document.querySelector<HTMLElement>('#study-credits')!.focus(), watchPresses('#study button[type="submit"]'))).toBe(true);
  });

  it('adds the pasted transcript rows, and makes a line in the paste box', async () => {
    await show('/transcript');
    (await found<HTMLButtonElement>('[data-test="update-transcript"]')).click();
    (await found<HTMLButtonElement>('[data-test="open-paste"]')).click();
    const box = await found<HTMLTextAreaElement>('[data-test="paste-input"]');
    await userEvent.fill(box, PASTE);
    expect(await matrix('[data-test="paste-append"]', DIALOG)).toEqual({ rest: true, 'textarea-paste-transcript-input': false });
  });

  it.each(['new-plan', 'rename'])('saves the plan name after %s', async (opener) => {
    await show('/plans/all');
    (await found<HTMLButtonElement>(`[data-test="${opener}"]:not(:disabled, [aria-disabled="true"])`)).click();
    await found('#plan-name');
    expect(await matrix(`${DIALOG} button[type="submit"]`, DIALOG)).toEqual({ rest: true, 'plan-name': true });
  });

  it('opens the new plan dialog from the plans page', async () => {
    await show('/plans/all');
    await found('[data-test="new-plan"]:not(:disabled, [aria-disabled="true"])');
    expect((await matrix('[data-test="new-plan"]')).rest).toBe(true);
  });

  it('keeps the page behind an open dialog still', async () => {
    await show('/plans/all');
    (await found<HTMLButtonElement>('[data-test="delete"]')).click();
    await found('[data-test="confirm-delete"]');
    const presses = watchPresses('[data-test="new-plan"], [data-test="confirm-delete"]');
    expect(await enterAt(() => restOn(DIALOG), presses)).toBe(false);
    expect(await enterAt(() => restOn(null), presses)).toBe(false);
  });

  it('plans from the generator', async () => {
    await show('/plans/generate');
    const ran = await matrix('form.generator-form button[type="submit"]');
    expect(misses(ran)).toEqual([]);
  });

  it('opens the event drawer of the calendar admin', async () => {
    const program = adminPrograms().programs[1]!;
    await show('/admin/calendar', {
      'GET /admin/grants': PROGRAM_ADMIN,
      'GET /admin/programs': { programs: [program] },
      'GET /academic-calendar': calendar([]),
    });
    await found('[data-test="add-event"]:not(:disabled)');
    expect((await matrix('[data-test="add-event"]')).rest).toBe(true);
  });

  it('saves a new calendar event from its drawer', async () => {
    const program = adminPrograms().programs[1]!;
    await show('/admin/calendar', { 'GET /admin/grants': PROGRAM_ADMIN, 'GET /admin/programs': { programs: [program] }, 'GET /academic-calendar': calendar([]) });
    (await found<HTMLButtonElement>('[data-test="add-event"]:not(:disabled)')).click();
    await found('[data-test="dialog-save"]');
    const ran = await matrix('[data-test="dialog-save"]', DIALOG);
    expect(misses(ran)).toEqual([]);
  });

  it('saves a new catalog course from its drawer', async () => {
    await show('/admin/catalog', { 'GET /admin/grants': CATALOG_MAINTAINER, 'GET /admin/programs': adminPrograms(), 'GET /courses/ZZ999': status(404, { statusCode: 404, code: 'not_found', message: 'x' }) });
    const code = await found<HTMLInputElement>('.link-form input');
    await userEvent.fill(code, 'ZZ999');
    await userEvent.keyboard('{Enter}');
    (await found<HTMLButtonElement>('[data-test="catalog-add"]')).click();
    await found('[data-test="dialog-save"]');
    const ran = await matrix('[data-test="dialog-save"]', DIALOG);
    expect(misses(ran)).toEqual([]);
  });

  it('sends a question from the advisor box, and makes a line with Shift', async () => {
    await show('/advisor');
    const box = await found<HTMLTextAreaElement>('[data-test="question"]');
    await userEvent.fill(box, 'Một câu hỏi');
    const presses = watchPresses('[data-test="send"]');
    expect(await enterAt(() => restOn(null), presses)).toBe(false);
    box.focus();
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(box.value).toContain('\n');
  });
});

describe('Enter never starts what destroys or sends data out', () => {
  const HARMFUL = '.btn.danger, .btn.leave, .btn.remove, [data-test="create-share-link"], [data-test="agree"]';

  it('signs nobody out and deletes nothing from the Settings page or its dialogs', async () => {
    const { fetch } = await show('/settings');
    await found('[data-test="sign-out-others"]');
    const presses = watchPresses(HARMFUL);
    expect(await enterAt(() => restOn(null), presses)).toBe(false);
    for (const opener of ['[data-test="sign-out-others"]', '#data .btn.danger']) {
      document.querySelector<HTMLButtonElement>(opener)!.dispatchEvent(new MouseEvent('click', { bubbles: false }));
      const trigger = document.querySelector<HTMLButtonElement>(opener)!;
      trigger.focus();
      await userEvent.keyboard('{Enter}');
    }
    expect(writesOf(fetch)).toEqual([]);
  });

  it('does not delete the account with Enter in the password field', async () => {
    const { fetch } = await show('/settings');
    (await found<HTMLButtonElement>('#data .btn.danger')).click();
    const password = await found<HTMLInputElement>('#delete-password');
    await userEvent.fill(password, 'zz-password-1');
    const presses = watchPresses(`${DIALOG} .btn.danger`);
    expect(await enterAt(() => password.focus(), presses)).toBe(false);
    expect(await enterAt(() => restOn(DIALOG), presses)).toBe(false);
    expect(writesOf(fetch)).toEqual([]);
  });

  it('does not revoke a session from the dialog itself', async () => {
    await show('/settings');
    (await found<HTMLButtonElement>('[data-test="sign-out-others"]')).click();
    await found('[data-test="confirm-sign-out-others"]');
    const presses = watchPresses(`${DIALOG} .btn.danger`);
    expect(await enterAt(() => restOn(DIALOG), presses)).toBe(false);
  });

  it('does not publish a share link from the share dialog', async () => {
    await show('/plans/all?share=1');
    (await found<HTMLButtonElement>('[data-test="share-plan-from-list"]')).click();
    await found('[data-test="create-share-link"]');
    const presses = watchPresses(HARMFUL);
    expect(await enterAt(() => restOn(DIALOG), presses)).toBe(false);
    expect(await enterAt(() => document.querySelector<HTMLElement>('[data-test="share-show-name"]')!.focus(), presses)).toBe(false);
  });

  it('does not agree to share the record with the advisor', async () => {
    await show('/advisor', { 'GET /advisor/consent': NOT_CONSENTED });
    const presses = watchPresses(HARMFUL);
    expect(await enterAt(() => restOn(null), presses)).toBe(false);
  });
});
