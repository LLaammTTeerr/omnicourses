import { mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY, type Lang } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import { SHELL_MESSAGES } from '../shell/messages.js';
import '../styles.css';
import { axeFindings } from '../testing/axe.js';
import { mockApi, status } from '../testing/fetch.js';
import { pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
import { expectStillUnderThePointer, movedSince, settledLayout } from '../testing/steady.js';
import type { DegreeAudit, TermSummary } from './api.js';
import { AUDIT_MESSAGES } from './messages.js';
import { auditWithCourseInProgress, degreeAudit, inProgressRow } from './testing/fixtures.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 780;
const ANSWER_TIMEOUT_MS = 5_000;
const FIELD_AND_TABLE_RULES = [
  'aria-valid-attr-value',
  'color-contrast',
  'duplicate-id-aria',
  'empty-table-header',
  'heading-order',
  'label',
  'label-content-name-mismatch',
  'landmark-unique',
  'scope-attr-valid',
  'target-size',
  'td-headers-attr',
  'th-has-data-cells',
];

afterEach(() => {
  delete document.documentElement.dataset.theme;
});

async function findingsInBothThemes(): Promise<string[]> {
  const findings: string[] = [];
  for (const theme of ['light', 'dark'] as const) {
    document.documentElement.dataset.theme = theme;
    await Promise.all(document.getAnimations().map((animation) => animation.finished));
    findings.push(...(await axeFindings(FIELD_AND_TABLE_RULES)).map((finding) => `${theme}: ${finding}`));
  }
  return findings;
}

it.each(['vi', 'en'] as const)('opens the Grades history by keyboard on a phone in %s', async (lang) => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  const first = degreeAudit().terms[0]!;
  const passed = { ...first.attempts[2]!, name: 'Đường truyền dữ liệu và giao thức mạng nâng cao' };
  const failed = { ...passed, grade: 4, passed: false };
  const outside = { ...first.attempts[0]!, code: 'ZZ999', name: 'Môn thử ngoài chương trình', requirementGroupId: null };
  const [unmatched] = degreeAudit().unmatchedCourses;
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit({ terms: [{ ...first, attempts: [failed, passed, outside] }], unmatchedCourses: [{ ...unmatched!, code: outside.code }] }),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/grades');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.element(page.getByRole('heading', { level: 1, name: AUDIT_MESSAGES[lang].gradesTitle })).toBeVisible();
  await expect.element(page.getByText(AUDIT_MESSAGES[lang].gradesAttempts(2), { exact: true })).toBeVisible();
  const history = page.getByRole('button', { name: AUDIT_MESSAGES[lang].attemptsOf(passed.code), exact: true });
  const failedAttempt = page.getByTitle(AUDIT_MESSAGES[lang].statuses.failed, { exact: true });
  await expect.element(failedAttempt).not.toBeInTheDocument();
  (history.element() as HTMLElement).focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(failedAttempt).toBeVisible();
  await expect.element(page.getByText(AUDIT_MESSAGES[lang].gradesOutside)).toBeVisible();
  await document.fonts.ready;

  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});

async function whatIfOnPhone(lang: Lang, audit: DegreeAudit, preview: () => Response) {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': { ...audit, groups: [] },
    'GET /users/me/transcript': { rows: [inProgressRow()] },
    'POST /users/me/audit/preview': preview,
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/grades');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  const { courseCode, courseName } = inProgressRow();
  const grade = page.getByRole('textbox', { name: `${AUDIT_MESSAGES[lang].grade} ${courseCode} ${courseName}` });
  await document.fonts.ready;
  const shown = () => [...document.querySelectorAll<HTMLElement>('[data-test="what-if-figure"]')].map((figure) => figure.innerText.replace(/\s+/g, ' ').trim());
  return { grade, shown };
}

const brokenWords = (selector: string) =>
  [...document.querySelectorAll(selector)].flatMap(({ firstChild: text }) =>
    [...text!.textContent!.matchAll(/\S+/g)].flatMap(({ 0: word, index }) => {
      const range = document.createRange();
      range.setStart(text!, index);
      range.setEnd(text!, index + word.length);
      return range.getClientRects().length > 1 ? [word] : [];
    }),
  );

it('keeps the names of the averages in whole words beside the longest classification on a phone', async () => {
  const fairlyGood = { classification: 'fairly_good' } as const;
  const { grade, shown } = await whatIfOnPhone('en', auditWithCourseInProgress(null, fairlyGood), () => Response.json(auditWithCourseInProgress(6.5, fairlyGood)));
  await userEvent.fill(grade, '6.5');
  await expect.poll(shown, { timeout: ANSWER_TIMEOUT_MS }).toContain('Classification Fairly good Fairly good');
  expect(brokenWords('[data-test="what-if-figure"] th')).toEqual([]);
});

it.each([
  { lang: 'vi', typed: '9,5', figures: ['ĐTB học kỳ – 9,50', 'GPA tích lũy 8,00 8,38', 'Xếp loại Giỏi Xuất sắc'] },
  { lang: 'en', typed: '9.5', figures: ['Term average – 9.50', 'Cumulative GPA 8.00 8.38', 'Classification Very good Excellent'] },
] as const)('marks a bad grade, offers Retry after a failure and shows the projected averages on a phone in $lang', async ({ lang, typed, figures }) => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const replies = [status(500)(), Response.json(auditWithCourseInProgress(9.5, { accumulatedAverage: 8.38, classification: 'excellent' }))];
  const { grade, shown } = await whatIfOnPhone(lang, auditWithCourseInProgress(), () => replies.shift()!);
  const m = AUDIT_MESSAGES[lang];

  await userEvent.fill(grade, '10.5');
  await expect.element(grade, { timeout: ANSWER_TIMEOUT_MS }).toHaveAccessibleDescription(m.whatIfBadGrade);
  await expect.element(grade).toBeInvalid();
  expect(await findingsInBothThemes()).toEqual([]);

  await userEvent.fill(grade, typed);
  const retry = page.getByRole('button', { name: SHELL_MESSAGES[lang].retry });
  await expect.element(retry, { timeout: ANSWER_TIMEOUT_MS }).toBeVisible();
  await expect.element(grade).not.toBeInvalid();
  expect(await findingsInBothThemes()).toEqual([]);

  await pressEnterOn(retry.element());
  await expect.element(page.getByRole('heading', { name: m.whatIf })).toHaveFocus();
  await expect.poll(shown, { timeout: ANSWER_TIMEOUT_MS }).toEqual([...figures]);
  expect(await findingsInBothThemes()).toEqual([]);
  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});

const DESKTOP_WIDTH = 1280;
const BORDER_PX = 1;
const column = (selector: string, side: 'left' | 'right') => [...new Set([...document.querySelectorAll(selector)].map((cell) => Math.round(cell.getBoundingClientRect()[side])))];

async function openWithEveryResult(path: string, width: number, ready: string, moreTerms: TermSummary[] = []): Promise<HTMLElement> {
  await page.viewport(width, PHONE_HEIGHT);
  const first = degreeAudit().terms[0]!;
  const graded = first.attempts[2]!;
  const failed = { ...graded, code: 'ZZ202', name: 'Học phần thử ZZ202', grade: 4.5, passed: false };
  const terms = [{ ...first, attempts: [...first.attempts, failed] }, { ...first, term: { year: 2024, number: 2 as const }, capViolations: [], loadCredits: first.credits, attempts: [{ ...failed, grade: 3.2 }, { ...graded, code: 'ZZ414', name: 'Học phần thử ZZ414', grade: null, result: 'in_progress' as const, passed: false, inProgress: true }] }];
  mockApi({ 'GET /admin/grants': NO_GRANTS, 'GET /users/me/audit': degreeAudit({ terms: [...terms, ...moreTerms] }), 'GET /notifications/unread-count': { unread: 0 }, 'GET /users/me/onboarding': NOT_STARTED });
  const { pinia, router } = await setup(path);
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.poll(() => document.querySelectorAll(ready).length).toBeGreaterThan(0);
  await document.fonts.ready;
  return document.querySelector<HTMLElement>('main .page')!;
}

it.each([DESKTOP_WIDTH, PHONE_WIDTH])('keeps every score, credit figure and code on one column, a failed score too, and moves nothing under the pointer (%i px)', async (width) => {
  const screen = await openWithEveryResult('/grades', width, '[data-test="grade-course"]');
  expect(document.querySelector('.outcome.failed')).not.toBeNull();
  expect(column('.grades tbody .outcome', 'right')).toHaveLength(1);
  expect(column('.grades tbody .badge', 'left')).toHaveLength(1);
  expect(column('.grades tbody tr > :nth-child(3)', 'right')).toHaveLength(1);
  await expectStillUnderThePointer(screen, [...screen.querySelectorAll('.grades tbody tr, .grades thead button, .stat-tile, [data-test="what-if"] li')]);

  const rows = [...screen.querySelectorAll<HTMLElement>('[data-test="grade-course"]')];
  const heights = rows.map((row) => row.offsetHeight);
  await userEvent.click(screen.querySelector('[data-test="grade-attempts"]')!);
  await expect.poll(() => screen.querySelectorAll('[data-test="grade-attempt"]').length).toBe(2);
  for (const [i, row] of rows.entries()) expect(Math.abs(row.offsetHeight - heights[i]!)).toBeLessThanOrEqual(BORDER_PX);
  expect(column('.grades tbody .outcome', 'right')).toHaveLength(1);
});

it('keeps the grade preview one size from the first digit to the answer', async () => {
  const { grade, shown } = await whatIfOnPhone('vi', auditWithCourseInProgress(), () => Response.json(auditWithCourseInProgress(9.5, { accumulatedAverage: 8.38, classification: 'excellent' })));
  await expect.element(grade).toBeVisible();
  const card = document.querySelector('[data-test="what-if"]')!;
  const before = new Map([...(await settledLayout(card))].filter(([element]) => element === card || element.matches('li, tr')));
  await userEvent.fill(grade, '9,5');
  await expect.poll(shown, { timeout: ANSWER_TIMEOUT_MS }).toContain('GPA tích lũy 8,00 8,38');
  await settledLayout(card);
  expect(movedSince(before)).toEqual([]);
});

it.each([DESKTOP_WIDTH, PHONE_WIDTH])('lines up the figures and chevrons of the audit groups, keeps a term with a warning as high as any other, and moves nothing under the pointer (%i px)', async (width) => {
  const screen = await openWithEveryResult('/audit', width, '[data-test="group"]');
  expect(column('.au-groups .figure > b', 'right')).toHaveLength(1);
  expect(column('.au-groups .row-chevron', 'left')).toHaveLength(1);
  expect(column('.au-groups .progress-track', 'right')).toHaveLength(1);
  const terms = [...screen.querySelectorAll<HTMLElement>('[data-test="terms"] tbody tr')];
  const heights = terms.map((row) => row.offsetHeight);
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(BORDER_PX);
  await expectStillUnderThePointer(screen, [...screen.querySelectorAll('.au-head, tr.course, [data-test="terms"] tbody tr, .mark')].filter((element) => element.checkVisibility()));
});

function fullTerm(number: 1 | 2, creditsLeftOut: number): TermSummary {
  const first = degreeAudit().terms[0]!;
  return { ...first, term: { year: 2025, number }, capViolations: [], loadCredits: 19, passedCredits: 12, attempts: [{ ...first.attempts[2]!, credits: 12 + creditsLeftOut }] };
}

it('starts the credit bar of every term at one place, with or without a note beside its credits', async () => {
  const screen = await openWithEveryResult('/audit', DESKTOP_WIDTH, '[data-test="group"]', [fullTerm(1, 4), fullTerm(2, 0)]);
  expect(screen.querySelectorAll('[data-test="term-passed-note"]')).toHaveLength(1);
  expect(column('[data-test="terms"] .load-bar', 'left')).toHaveLength(1);
  expect(column('[data-test="term-passed"]', 'left')).toHaveLength(1);
});

it('gives the progress bars of a phone the whole width of the group', async () => {
  const screen = await openWithEveryResult('/audit', PHONE_WIDTH, '[data-test="group"]');
  const head = screen.querySelector('.au-head')!.getBoundingClientRect();
  expect(screen.querySelector('.au-head .progress-track')!.getBoundingClientRect().width).toBeGreaterThan(head.width * 0.75);
});

it.each([DESKTOP_WIDTH, PHONE_WIDTH])('ends the Credits heading over its figures at %i px', async (width) => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  const screen = await openWithEveryResult('/grades', width, '[data-test="grade-course"]');
  const right = (cell: Element) => {
    const words = document.createRange();
    words.selectNodeContents(cell);
    return words.getBoundingClientRect().right;
  };
  expect(right(screen.querySelector('[data-test="sort-credits"] span')!)).toBeCloseTo(right(screen.querySelector('[data-test="grade-course"] td:nth-child(3)')!), 0);
});
