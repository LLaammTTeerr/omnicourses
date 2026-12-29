import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import type { App as VueApp } from 'vue';
import { createMemoryHistory } from 'vue-router';
import { createOmniCourseApp } from '../app.js';
import { authResult } from '../auth/testing/fixtures.js';
import { SESSION_STORAGE_KEY } from '../auth/store.js';
import type { Guide } from '../guides/api.js';
import { guideText } from '../guides/testing/guide-fixtures.js';
import { LANG_STORAGE_KEY } from '../locale.js';
import { createAppRouter } from '../router.js';
import { axeFindings } from '../testing/axe.js';
import { mockApi, status } from '../testing/fetch.js';
import { nextTerm } from './board.js';
import { currentTermNow } from '../terms.js';
import { TERM_CODES_MESSAGES } from './term-codes-messages.js';
import { course, CURRICULUM, ELECTIVE_GROUP, listItem, OTHER_ID, plan, PLAN_ID, report } from './testing/fixtures.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 740;
const RULES = ['button-name', 'link-name', 'label', 'label-content-name-mismatch', 'color-contrast', 'list', 'listitem', 'target-size', 'heading-order', 'aria-allowed-attr'];
const GUIDE: Guide = { id: 'register-courses', group: 'registration', texts: { vi: guideText({ steps: [{ text: 'Mở cổng thử.' }] }) } };
const PLACEMENTS = 3;
const CAPS = { min: 9, max: 22 };
const TERM_METER = '.trow:has([data-test="list-term-codes"]) .cap';
const LONG_NAME = 'Lộtrìnhthửvớimộtcáitênrấtrấtdàikhôngcódấucáchnàocả';

let app: VueApp | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => {
  app?.unmount();
  host?.remove();
  sessionStorage.clear();
  localStorage.clear();
});

async function openApp(path: string, lang: 'vi' | 'en'): Promise<void> {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  sessionStorage.setItem(SESSION_STORAGE_KEY, 'zz-saved');
  const placements = [course('ZZ101'), course('ZZ201'), { kind: 'slot' as const, courseCode: null, requirementGroupId: ELECTIVE_GROUP, credits: 4 }];
  expect(placements).toHaveLength(PLACEMENTS);
  mockApi({
    'POST /auth/refresh': () => Response.json(authResult()),
    'GET /admin/grants': { userId: authResult().user.id, programs: [], permissions: [] },
    'GET /notifications/unread-count': { count: 0 },
    'GET /guides/register-courses': GUIDE,
    'GET /plans': { plans: [listItem({ name: LONG_NAME }), listItem({ id: OTHER_ID, name: 'Second' })] },
    [`GET /plans/${PLAN_ID}`]: plan([{ term: nextTerm(currentTermNow()), placements }]),
    [`GET /plans/${PLAN_ID}/issues`]: report({ terms: [{ term: nextTerm(currentTermNow()), kind: 'main', credits: 12, caps: CAPS }] }),
    'GET /users/me/transcript': { rows: [] },
    'GET /users/me/audit': status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' }),
    'GET /programs/APCS/curricula/2024': CURRICULUM,
  });
  const router = createAppRouter(createMemoryHistory());
  host = document.createElement('div');
  document.body.append(host);
  app = createOmniCourseApp(router);
  app.mount(host);
  await router.push(path);
}

const boxOf = (element: Element) => element.getBoundingClientRect();

async function openGuide(lang: 'vi' | 'en'): Promise<void> {
  await openApp('/guides/register-courses', lang);
  await expect.poll(() => document.querySelectorAll('[data-test="term-course"]').length).toBe(PLACEMENTS);
}

describe('next term course codes on a phone', () => {
  it.each(['vi', 'en'] as const)('passes axe and does not scroll sideways in %s', async (lang) => {
    await openGuide(lang);
    await expect.poll(() => axeFindings(RULES)).toEqual([]);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  });

  it('writes each name under its code, so that every row has the same shape', async () => {
    await openGuide('en');
    for (const row of document.querySelectorAll('[data-test="term-course"] .what')) {
      const [code, name] = [...row.children].map(boxOf);
      expect(name!.left).toBe(code!.left);
      expect(name!.top).toBeGreaterThanOrEqual(code!.bottom);
    }
  });

  it('copies each code and all of them by keyboard alone', async () => {
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await openGuide('en');
    const first = page.getByRole('button', { name: 'Copy ZZ101' });
    (first.element() as HTMLElement).focus();

    await userEvent.keyboard('{Enter}');
    await expect.poll(() => writeText.mock.lastCall).toEqual(['ZZ101']);
    await expect.element(first).toHaveFocus();

    await userEvent.tab();
    await userEvent.keyboard(' ');
    await expect.poll(() => writeText.mock.lastCall).toEqual(['ZZ201']);

    await userEvent.tab();
    await userEvent.tab();
    await expect.element(page.getByRole('button', { name: 'Copy all' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect.poll(() => writeText.mock.lastCall).toEqual(['ZZ101, ZZ201']);
  });
});

describe('course codes from a term column of the plan editor on a phone', () => {
  it.each(['vi', 'en'] as const)('opens a dialog that passes axe, by keyboard, and gives the focus back in %s', async (lang) => {
    await openApp(`/plans/${PLAN_ID}`, lang);
    const button = page.getByRole('button', { name: TERM_CODES_MESSAGES[lang].copyCodes });
    await expect.element(button).toBeInTheDocument();
    await expect.poll(() => document.querySelector(TERM_METER)).not.toBeNull();
    expect(boxOf(button.element()).top).toBeGreaterThanOrEqual(boxOf(document.querySelector(TERM_METER)!).bottom);
    expect(boxOf(button.element()).width).toBeLessThan(boxOf(document.querySelector(TERM_METER)!).width);
    (button.element() as HTMLElement).focus();

    await userEvent.keyboard('{Enter}');
    await expect.poll(() => document.querySelectorAll('dialog[open] [data-test="term-course"]').length).toBe(PLACEMENTS);
    await expect.poll(() => axeFindings(RULES)).toEqual([]);
    const dialog = document.querySelector('dialog[open]')!;
    expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);

    await userEvent.keyboard('{Escape}');
    await expect.element(button).toHaveFocus();
  });
});
