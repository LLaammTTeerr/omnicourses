import { mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import { SHELL_MESSAGES } from '../shell/messages.js';
import '../styles.css';
import { axeFindings } from '../testing/axe.js';
import { mockApi, status } from '../testing/fetch.js';
import { pressEnterOn } from '../testing/focus.js';
import { setup } from '../testing/signed-in.js';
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
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': degreeAudit({ terms: [{ ...first, attempts: [failed, passed] }] }),
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/grades');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  await expect.element(page.getByRole('heading', { level: 1, name: AUDIT_MESSAGES[lang].gradesTitle })).toBeVisible();
  const history = page.getByText(AUDIT_MESSAGES[lang].gradesHasFailure, { exact: true });
  await expect.element(history).toBeInTheDocument();
  const summary = history.element().closest('summary')!;
  expect(history.element().getBoundingClientRect().height).toBeGreaterThan(0);
  const failedAttempt = page.getByText(AUDIT_MESSAGES[lang].statuses.failed, { exact: true });
  await expect.element(failedAttempt).not.toBeVisible();
  summary.focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(failedAttempt).toBeVisible();
  await document.fonts.ready;

  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});

it.each([
  { lang: 'vi', typed: '9,5', figures: ['ĐTB học kỳ — → 9,5', 'ĐTB tích lũy 8 → 8,38', 'Xếp loại Giỏi → Xuất sắc'] },
  { lang: 'en', typed: '9.5', figures: ['Term average — → 9.5', 'Accumulated average 8 → 8.38', 'Classification Very good → Excellent'] },
] as const)('marks a bad grade, offers Retry after a failure and shows the projected averages on a phone in $lang', async ({ lang, typed, figures }) => {
  await page.viewport(PHONE_WIDTH, PHONE_HEIGHT);
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const replies = [status(500)(), Response.json(auditWithCourseInProgress(9.5, { accumulatedAverage: 8.38, classification: 'excellent' }))];
  mockApi({
    'GET /admin/grants': NO_GRANTS,
    'GET /users/me/audit': { ...auditWithCourseInProgress(), groups: [] },
    'GET /users/me/transcript': { rows: [inProgressRow()] },
    'POST /users/me/audit/preview': () => replies.shift()!,
    'GET /notifications/unread-count': { unread: 0 },
    'GET /users/me/onboarding': NOT_STARTED,
  });
  const { pinia, router } = await setup('/grades');
  mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
  const m = AUDIT_MESSAGES[lang];
  const { courseCode, courseName } = inProgressRow();
  const grade = page.getByRole('textbox', { name: `${m.grade} ${courseCode} ${courseName}` });
  await document.fonts.ready;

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
  const shown = () => [...document.querySelectorAll<HTMLElement>('[data-test="what-if-figure"]')].map((figure) => figure.innerText.replace(/\s+/g, ' ').trim());
  await expect.poll(shown, { timeout: ANSWER_TIMEOUT_MS }).toEqual([...figures]);
  expect(await findingsInBothThemes()).toEqual([]);
  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});
