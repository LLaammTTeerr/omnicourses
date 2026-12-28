import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from '../admin/testing/fixtures.js';
import App from '../App.vue';
import { LANG_STORAGE_KEY } from '../locale.js';
import { NOT_STARTED } from '../onboarding/api.js';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';
import { AUDIT_MESSAGES } from './messages.js';
import { degreeAudit } from './testing/fixtures.js';

const PHONE_WIDTH = 360;
const PHONE_HEIGHT = 780;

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
  const history = page.getByText(AUDIT_MESSAGES[lang].gradesAttempts(2), { exact: false });
  await expect.element(history).toBeInTheDocument();
  const summary = history.element().closest('summary')!;
  expect(history.element().getBoundingClientRect().height).toBeGreaterThan(0);
  const failedAttempt = page.getByText(AUDIT_MESSAGES[lang].statuses.failed, { exact: true });
  await expect.element(failedAttempt).not.toBeVisible();
  summary.focus();
  await userEvent.keyboard('{Enter}');
  await expect.element(failedAttempt).toBeVisible();
  await expect.element(page.getByText(AUDIT_MESSAGES[lang].gradesOutside)).toBeVisible();
  await document.fonts.ready;

  expect(document.documentElement.scrollWidth).toBe(document.documentElement.clientWidth);
});
