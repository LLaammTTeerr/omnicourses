import axe from 'axe-core';
import type { Locator, Page, ViewportSize } from '@playwright/test';
import { createAccessRecipient, makeAdmin, withFixtureDatabase } from './admin-journeys.ts';
import { API_URL } from './environment.mjs';
import { expect, test } from './fixtures.ts';
import { addCourse, csvHeader, editSavedTranscript, importTranscript, openPlan, saveTranscript, settle, sharePlan, signUp, signUpAndOnboard, syntheticAccount } from './journeys.ts';

const WCAG_21_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const BEST_PRACTICE_RULES = [
  'heading-order',
  'aria-allowed-role',
  'empty-heading',
  'landmark-one-main',
  'landmark-unique',
  'landmark-no-duplicate-banner',
  'landmark-no-duplicate-main',
  'landmark-no-duplicate-contentinfo',
];
const GATE_BROWSER = 'chromium';
const WIDE: ViewportSize = { width: 1280, height: 800 };
const NARROW: ViewportSize = { width: 360, height: 800 };
const TEST_TIMEOUT_MS = 10 * 60_000;
const STATE_TIMEOUT_MS = 15_000;
const LANG_STORAGE_KEY = 'omnicourse.lang';

type Theme = 'light' | 'dark';
type Lang = 'en' | 'vi';
interface Variant {
  viewport: ViewportSize;
  theme: Theme;
}
interface Screen {
  name: string;
  url: string;
  ready: (page: Page) => Locator;
  open?: (page: Page) => Promise<void>;
  landsOn?: string;
  lang?: Lang;
}

const ENGLISH_VARIANTS: Variant[] = [
  { viewport: WIDE, theme: 'light' },
  { viewport: WIDE, theme: 'dark' },
  { viewport: NARROW, theme: 'light' },
];
const VIETNAMESE_VARIANTS: Variant[] = [{ viewport: WIDE, theme: 'light' }];

declare global {
  interface Window {
    axe?: typeof axe;
  }
}

const describeVariant = (lang: Lang, { viewport, theme }: Variant) => `${viewport.width} px, ${theme}, ${lang}`;

function findings(violations: axe.Result[]): string[] {
  return violations.flatMap((rule) => rule.nodes.map((node) => `${rule.id} (${rule.impact}): ${node.target.flat().join(' ')}`));
}

async function scan(page: Page, { viewport, theme }: Variant): Promise<string[]> {
  await page.setViewportSize(viewport);
  await page.evaluate((next) => {
    document.documentElement.dataset.theme = next;
  }, theme);
  await settle(page);
  const results = await page.evaluate(
    ({ tags, rules }) =>
      window.axe!.run(document, {
        runOnly: { type: 'tag', values: tags },
        rules: Object.fromEntries(rules.map((id) => [id, { enabled: true }])),
        resultTypes: ['violations'],
      }),
    { tags: WCAG_21_AA_TAGS, rules: BEST_PRACTICE_RULES },
  );
  return findings(results.violations);
}

const shows = (locator: Locator) => expect(locator.first()).toBeVisible({ timeout: STATE_TIMEOUT_MS });
const isAt = (page: Page, url: string) => expect(page).toHaveURL(new URL(url, page.url()).href, { timeout: STATE_TIMEOUT_MS });
const heading = (name: string, level = 1) => (page: Page) => page.getByRole('heading', { level, name, exact: true });
const ADMIN_SECTION_LEVEL = 2;
const byTestId = (testId: string) => (page: Page) => page.getByTestId(testId);
const SERVICE_UNAVAILABLE = 503;
const PLAN_LIST: Screen = { name: 'plan list', url: '/plans/all', ready: (page) => page.getByTestId('plan').or(page.getByTestId('empty')) };

async function checkScreen(page: Page, screen: Screen): Promise<void> {
  const lang = screen.lang ?? 'en';
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key: LANG_STORAGE_KEY, value: lang });
  await page.setViewportSize(WIDE);
  await page.goto(screen.url);
  await page.waitForLoadState('networkidle');
  await isAt(page, screen.url);
  await shows(screen.ready(page));
  await expect(page.locator('[role="alert"]:visible')).toHaveCount(0);
  await screen.open?.(page);
  await page.waitForLoadState('networkidle');
  await isAt(page, screen.landsOn ?? screen.url);
  await page.addScriptTag({ content: axe.source });
  for (const variant of lang === 'en' ? ENGLISH_VARIANTS : VIETNAMESE_VARIANTS) {
    expect.soft(await scan(page, variant), `${screen.name}, ${describeVariant(lang, variant)}`).toEqual([]);
  }
}

async function checkScreens(page: Page, screens: Screen[]): Promise<void> {
  for (const screen of screens) await test.step(screen.name, () => checkScreen(page, screen));
}

const dialog = (page: Page) => page.getByRole('dialog');
const alertDialog = (page: Page) => page.getByRole('alertdialog');
const invalidIn = (locator: Locator) => locator.locator('[aria-invalid="true"], [role="alert"], .field-error');
const attributeValue = (value: string) => value.replace(/["\\]/g, '\\$&');
const csvCell = (value: string | number | null) => (value === null ? '' : `"${String(value).replace(/"/g, '""')}"`);

const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;
const DAYS_PER_WEEK = 7;
const FIRST_MONTH_OF_ACADEMIC_YEAR = 8;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const plus = (day: string, days: number) => isoDay(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS);
const TODAY = isoDay(Date.now() + VIETNAM_OFFSET_MS);
const MONDAY = plus(TODAY, -((new Date(`${TODAY}T00:00:00Z`).getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
const ACADEMIC_YEAR = Number(TODAY.slice(5, 7)) >= FIRST_MONTH_OF_ACADEMIC_YEAR ? Number(TODAY.slice(0, 4)) : Number(TODAY.slice(0, 4)) - 1;
const LAST_TERM_START_DAYS_BACK = 91;
const UPCOMING_REGISTRATION_DAYS_AHEAD = 8;
const NEXT_TERM_START_DAYS_AHEAD = 44;
const WEEKS_AHEAD_WITHOUT_EVENTS = 3;

const MARK = 'PA5 a11y';
const CALENDAR_SEED_LOCK = 5_240_024;
const TERM_START = `${MARK} Bắt đầu học kỳ 1`;
const REGISTRATION_NOW = `${MARK} Đăng ký học phần học kỳ 2`;
const REGISTRATION_SOON = `${MARK} Đăng ký học phần học kỳ hè`;
const REGISTRATION_SHOWN = /Term 2 course registration|Đăng ký học phần học kỳ 2/;
const EVENTS = [
  { kind: 'term_start', term: 1, from: plus(MONDAY, -LAST_TERM_START_DAYS_BACK), to: plus(MONDAY, -LAST_TERM_START_DAYS_BACK), title: TERM_START, titleEn: `${MARK} Term 1 starts` },
  { kind: 'exam_period', term: 1, from: plus(TODAY, -3), to: TODAY, title: `${MARK} Thi cuối kỳ học kỳ 1`, titleEn: `${MARK} Term 1 final exams` },
  { kind: 'holiday', term: null, from: plus(TODAY, -1), to: plus(TODAY, -1), title: `${MARK} Nghỉ lễ`, titleEn: `${MARK} Holiday` },
  { kind: 'registration', term: 2, from: plus(TODAY, -2), to: plus(TODAY, 3), title: REGISTRATION_NOW, titleEn: `${MARK} Term 2 course registration`, sourceUrl: 'https://example.com/pa5-a11y/registration', notes: 'Synthetic note: register before the window closes.' },
  { kind: 'add_drop', term: 2, from: TODAY, to: plus(TODAY, 1), title: `${MARK} Điều chỉnh học phần học kỳ 2`, titleEn: `${MARK} Term 2 add and drop` },
  { kind: 'other', term: 1, from: TODAY, to: TODAY, title: `${MARK} Sinh hoạt lớp`, titleEn: null },
  { kind: 'term_end', term: 1, from: plus(MONDAY, 6), to: plus(MONDAY, 6), title: `${MARK} Kết thúc học kỳ 1`, titleEn: `${MARK} Term 1 ends` },
  { kind: 'registration', term: 3, from: plus(TODAY, UPCOMING_REGISTRATION_DAYS_AHEAD), to: plus(TODAY, UPCOMING_REGISTRATION_DAYS_AHEAD + 3), title: REGISTRATION_SOON, titleEn: `${MARK} Summer term registration` },
  { kind: 'term_start', term: 2, from: plus(TODAY, NEXT_TERM_START_DAYS_AHEAD), to: plus(TODAY, NEXT_TERM_START_DAYS_AHEAD), title: `${MARK} Bắt đầu học kỳ 2`, titleEn: `${MARK} Term 2 starts` },
];

async function seedCalendar(): Promise<void> {
  await withFixtureDatabase(async (db) => {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock($1)', [CALENDAR_SEED_LOCK]);
    const { rows } = await db.query<{ count: number }>('SELECT count(*)::int AS count FROM academic_calendar WHERE title LIKE $1', [`${MARK}%`]);
    if (rows[0]!.count === 0) {
      for (const event of EVENTS) {
        await db.query(
          `INSERT INTO academic_calendar (program_id, academic_year, term, kind, starts_on, ends_on, title, title_en, source_url, notes)
           SELECT id, $1, $2, $3, $4, $5, $6, $7, $8, $9 FROM programs WHERE code = 'APCS'`,
          [ACADEMIC_YEAR, event.term, event.kind, event.from, event.to, event.title, event.titleEn, event.sourceUrl ?? null, event.notes ?? null],
        );
      }
    }
    await db.query('COMMIT');
  });
}

const OLDER_NOTIFICATIONS = 51;

async function seedNotifications(userId: string): Promise<void> {
  await withFixtureDatabase(async (db) => {
    const fromEvent = (kind: string, title: string, createdAt: string, readAt: string | null) =>
      db.query(
        `INSERT INTO notifications (user_id, kind, calendar_event_id, program_code, academic_year, term, starts_on, ends_on, title, title_en, created_at, read_at)
         SELECT $1, $2, e.id, 'APCS', e.academic_year, e.term, e.starts_on, e.ends_on, e.title, e.title_en, $3, $4 FROM academic_calendar e WHERE e.title = $5
         ON CONFLICT ("user_id", "calendar_event_id", "kind") DO NOTHING`,
        [userId, kind, createdAt, readAt, title],
      );
    await fromEvent('registration_soon', REGISTRATION_SOON, `${TODAY}T00:05:00+07:00`, null);
    await fromEvent('registration_open', REGISTRATION_NOW, `${plus(TODAY, -2)}T00:05:00+07:00`, `${plus(TODAY, -2)}T09:00:00+07:00`);
    await fromEvent('term_start', TERM_START, `${plus(MONDAY, -LAST_TERM_START_DAYS_BACK)}T00:05:00+07:00`, `${plus(MONDAY, -LAST_TERM_START_DAYS_BACK)}T09:00:00+07:00`);
    await db.query(
      `INSERT INTO notifications (user_id, kind, created_at, read_at)
       SELECT $1, 'transcript_changed', now() - make_interval(days => 100 + g), now() - make_interval(days => 100 + g) + interval '1 hour'
       FROM generate_series(1, $2::int) AS g`,
      [userId, OLDER_NOTIFICATIONS],
    );
  });
}

async function userIdOf(page: Page): Promise<string> {
  await page.goto('/settings');
  const userId = await page.getByLabel('User ID', { exact: true }).inputValue();
  expect(userId).toMatch(/^[\da-f-]{36}$/i);
  return userId;
}

async function freshOnboardingSession(page: Page): Promise<void> {
  const response = await page.request.post(`${API_URL}/auth/sign-up`, { data: { ...syntheticAccount(), acceptedTerms: true } });
  expect(response.status()).toBe(201);
  const { token } = await response.json();
  await page.evaluate((value) => {
    sessionStorage.removeItem('omnicourse.session-account');
    sessionStorage.setItem('omnicourse.session', value);
  }, token);
  await page.goto('/onboarding');
}

const ONBOARDING_STEPS = 4;
const wizardNext = (page: Page) => page.locator('.wizard-step button[type="submit"]');

async function wizardStep(page: Page): Promise<number> {
  await shows(page.getByTestId('eyebrow'));
  return Number(/\d+/.exec((await page.getByTestId('eyebrow').textContent()) ?? '')?.[0]);
}

async function toStep(page: Page, target: number): Promise<void> {
  for (let attempt = 0; attempt < ONBOARDING_STEPS; attempt++) {
    const step = await wizardStep(page);
    if (step === target) return;
    if (step === 1) await page.getByTestId('program-APCS').click();
    if (step === 2) await page.getByTestId('cohort-2024').click();
    await wizardNext(page).click();
    await expect.poll(() => wizardStep(page), { timeout: STATE_TIMEOUT_MS }).not.toBe(step);
  }
  throw new Error(`onboarding did not reach step ${target}`);
}

async function uploadCsv(page: Page, rows: string[]): Promise<void> {
  const header = await csvHeader(page);
  await page.getByTestId('import-file').setInputFiles({ name: 'synthetic.csv', mimeType: 'text/csv', buffer: Buffer.from(`${[header, ...rows].join('\n')}\n`) });
}

async function previewCsv(page: Page, rows: string[], expected: string): Promise<void> {
  await uploadCsv(page, rows);
  await page.getByTestId('import-preview').click();
  await shows(page.getByTestId(expected));
}

const opens = (testId: string, expected: (page: Page) => Locator = dialog) => async (page: Page) => {
  await page.getByTestId(testId).first().click();
  await shows(expected(page));
};

const savesEmpty = (testId: string) => async (page: Page) => {
  await opens(testId)(page);
  await dialog(page).getByTestId('dialog-save').click();
  await shows(invalidIn(dialog(page)));
};

test.describe.configure({ mode: 'parallel' });
test.skip(({ browserName }) => browserName !== GATE_BROWSER, 'axe checks the DOM; one engine is enough');
test.setTimeout(TEST_TIMEOUT_MS);
test.use({ actionTimeout: STATE_TIMEOUT_MS });
test.beforeEach(seedCalendar);

test('a screen that redirects or shows an error fails its check', async ({ page }) => {
  await page.goto('/');
  await expect(checkScreen(page, { name: 'dashboard, signed out', url: '/dashboard', ready: heading('Dashboard') })).rejects.toThrow();
  await expect(checkScreen(page, { name: 'unknown guide', url: '/guides/zz-no-such-guide', ready: heading('Test guide zz-no-such-guide') })).rejects.toThrow();
});

test('a screen whose data fails to load at its own address fails its check', async ({ page }) => {
  await signUpAndOnboard(page);
  await page.route('**/api/plans', (route) => (route.request().method() === 'GET' ? route.fulfill({ status: SERVICE_UNAVAILABLE }) : route.fallback()));
  await expect(checkScreen(page, PLAN_LIST)).rejects.toThrow();
});

test('signed-out screens', async ({ page }) => {
  await page.goto('/');
  await checkScreens(page, [
    { name: 'home', url: '/', ready: heading('Know exactly what you still need to graduate.') },
    { name: 'sign-in', url: '/sign-in', ready: heading('Sign in') },
    { name: 'sign-up', url: '/sign-up', ready: heading('Create account') },
    { name: 'privacy, signed out', url: '/privacy', ready: heading('Privacy notice') },
    { name: 'guides, signed out', url: '/guides', ready: byTestId('guide-zz-six-months') },
    { name: 'guide detail', url: '/guides/zz-six-months', ready: heading('Test guide zz-six-months') },
    { name: 'shared plan, invalid token', url: '/shared/not-a-valid-token', ready: heading('This plan is not shared') },
  ]);
});

test('onboarding steps', async ({ page }) => {
  await signUp(page, syntheticAccount());
  await expect(page).toHaveURL(/\/onboarding/);
  const missing = (p: Page) => shows(p.locator('#missing'));
  const onboarding = byTestId('eyebrow');
  await checkScreens(page, [
    { name: 'onboarding step 1', url: '/onboarding', ready: onboarding },
    { name: 'onboarding step 1, other programs open', url: '/onboarding', ready: onboarding, open: async (p) => {
      await p.getByTestId('not-listed-choice').click();
      await p.locator('[data-test="not-offered"] summary').click();
      await expect(p.getByTestId('not-offered')).toHaveAttribute('open', '');
    } },
    { name: 'onboarding step 1, no answer', url: '/onboarding', ready: onboarding, open: async (p) => { await wizardStep(p); await wizardNext(p).click(); await missing(p); } },
    { name: 'onboarding step 1, program not listed', url: '/onboarding', ready: onboarding, open: async (p) => { await p.getByTestId('not-listed-choice').click(); await shows(p.getByTestId('not-listed')); } },
    { name: 'onboarding step 2', url: '/onboarding', ready: onboarding, open: (p) => toStep(p, 2) },
    { name: 'onboarding step 2, no answer', url: '/onboarding', ready: onboarding, open: async (p) => { await toStep(p, 2); await wizardNext(p).click(); await missing(p); } },
    { name: 'onboarding step 2, year not listed', url: '/onboarding', ready: onboarding, open: async (p) => { await toStep(p, 2); await p.getByTestId('year-not-listed-choice').click(); await shows(p.getByTestId('not-listed')); } },
    { name: 'onboarding step 3', url: '/onboarding', ready: onboarding, open: (p) => toStep(p, 3) },
    { name: 'onboarding step 3, term list open', url: '/onboarding', ready: onboarding, open: async (p) => { await toStep(p, 3); await p.getByRole('combobox').first().click(); await shows(p.getByRole('listbox')); } },
    { name: 'onboarding step 4', url: '/onboarding', ready: onboarding, open: (p) => toStep(p, 4) },
    { name: 'onboarding step 4, credits error', url: '/onboarding', ready: onboarding, open: async (p) => { await toStep(p, 4); await p.locator('#onboarding-credits').fill('0'); await shows(p.getByTestId('credits-error')); } },
    { name: 'onboarding finished, dashboard toast', url: '/onboarding', ready: onboarding, landsOn: '/dashboard', open: async (p) => {
      await freshOnboardingSession(p);
      await toStep(p, 4);
      await wizardNext(p).click();
      await expect(p).toHaveURL(/\/dashboard/, { timeout: STATE_TIMEOUT_MS });
      await expect(p.getByTestId('toast')).not.toBeEmpty({ timeout: STATE_TIMEOUT_MS });
    } },
  ]);
});

test('student screens', async ({ page }) => {
  await signUpAndOnboard(page);
  const retakeRows = [
    '2024-1\tCS251\tSynthetic programming course\t4\t3.2',
    '2024-2\tCS251\tSynthetic programming course\t4\t8.7',
  ];
  await importTranscript(page, retakeRows.join('\n'));
  await openPlan(page);
  const planUrl = page.url();
  await addCourse(page, 'CS252');
  const shareUrl = await sharePlan(page);
  const generator = (p: Page) => p.getByRole('button', { name: 'Generate plan', exact: true });
  const generate = async (p: Page) => {
    await p.getByRole('button', { name: 'Generate plan', exact: true }).click();
    await shows(p.getByTestId('generated-preview'));
  };
  const retakeHeading = (p: Page) => p.getByRole('heading', { level: 3, name: /\bCS251$/ });
  const attemptsButton = (p: Page) => p.getByTestId('grade-course').filter({ has: retakeHeading(p) }).getByTestId('grade-attempts');
  const grades: Screen = {
    name: 'grades with a retake',
    url: '/grades',
    ready: retakeHeading,
    open: async (p) => {
      await expect(attemptsButton(p)).toHaveAttribute('aria-expanded', 'false');
      await expect(p.getByTestId('grade-attempt')).toHaveCount(0);
    },
  };
  const gradesWithOpenAttempts: Screen = {
    ...grades,
    name: 'grades with open retake attempts',
    open: async (p) => {
      await attemptsButton(p).click();
      await expect(attemptsButton(p)).toHaveAttribute('aria-expanded', 'true');
      const rows = p.getByTestId('grade-attempt');
      await expect(rows).toHaveCount(retakeRows.length);
      for (const row of await rows.all()) await expect(row).toBeVisible();
    },
  };
  await checkScreens(page, [
    { name: 'dashboard', url: '/dashboard', ready: byTestId('donut') },
    { name: 'dashboard, Vietnamese', url: '/dashboard', ready: byTestId('donut'), lang: 'vi' },
    { name: 'calendar, week without events', url: '/calendar', ready: byTestId('subtitle'), open: async (p) => {
      for (let week = 0; week < WEEKS_AHEAD_WITHOUT_EVENTS; week++) await p.getByTestId('next').click();
      await expect(p.getByTestId('week').getByTestId('event')).toHaveCount(0);
    } },
    { name: 'notifications', url: '/notifications', ready: byTestId('empty') },
    { name: 'audit', url: '/audit', ready: byTestId('graduation') },
    grades,
    { ...grades, name: 'grades with a retake, Vietnamese', lang: 'vi' },
    gradesWithOpenAttempts,
    { ...gradesWithOpenAttempts, name: 'grades with open retake attempts, Vietnamese', lang: 'vi' },
    { name: 'transcript', url: '/transcript', ready: byTestId('summary') },
    { name: 'transcript editing table', url: '/transcript', ready: byTestId('summary'), open: async (p) => { await editSavedTranscript(p); await shows(p.getByTestId('rows')); } },
    { name: 'transcript paste dialog', url: '/transcript', ready: byTestId('summary'), open: async (p) => {
      await editSavedTranscript(p);
      await p.getByRole('button', { name: 'Paste grades table' }).click();
      await p.getByLabel('Grades table text').fill('2024-1\tCS252\tSynthetic course\t4\t7.5');
    } },
    { name: 'explorer', url: '/explorer', ready: byTestId('group') },
    { name: 'explorer course drawer', url: '/explorer', landsOn: '/explorer?q=CS251', ready: byTestId('group'), open: async (p) => { await p.getByLabel('Search courses').fill('CS251'); await p.getByTestId('course-CS251').first().click(); await shows(dialog(p)); } },
    PLAN_LIST,
    { name: 'plan editor', url: planUrl, ready: byTestId('share-plan') },
    { name: 'plan share dialog', url: planUrl, ready: byTestId('share-plan'), open: opens('share-plan') },
    { name: 'plan generator', url: '/plans/new', ready: generator },
    { name: 'plan generator preview', url: '/plans/new', ready: generator, open: generate },
    { name: 'plan generator save dialog', url: '/plans/new', ready: generator, open: async (p) => {
      await generate(p);
      await p.getByRole('button', { name: 'Save plan', exact: true }).click();
      await shows(dialog(p));
    } },
    { name: 'advisor', url: '/advisor', ready: byTestId('consent') },
    { name: 'guides, signed in', url: '/guides', ready: byTestId('guide-zz-six-months') },
    { name: 'settings', url: '/settings', ready: byTestId('sessions') },
    { name: 'settings, staff access open', url: '/settings', ready: byTestId('sessions'), open: async (p) => { await p.locator('[data-test="staff-access"] summary').click(); await shows(p.getByTestId('user-id')); } },
    { name: 'settings delete dialog', url: '/settings', ready: byTestId('sessions'), open: async (p) => {
      await p.getByRole('button', { name: 'Delete account', exact: true }).click();
      await shows(alertDialog(p));
    } },
    { name: 'privacy, signed in', url: '/privacy', ready: heading('Privacy notice') },
    { name: 'shared plan, valid token', url: shareUrl, ready: byTestId('readonly-banner') },
  ]);
});

test('student calendar, notifications and dashboard with data', async ({ page }) => {
  await signUpAndOnboard(page);
  const userId = await userIdOf(page);
  await importTranscript(page);
  await editSavedTranscript(page);
  await page.getByLabel(/^Grade \(out of 10\), row 1/).fill('9.1');
  await saveTranscript(page);
  await seedNotifications(userId);
  const registration = (scope: Locator) => scope.getByTestId('event').filter({ hasText: REGISTRATION_SHOWN }).first();
  const calendar = byTestId('subtitle');
  const toMonth = async (p: Page) => { await p.getByTestId('tab-month').click(); await shows(p.getByTestId('month').getByTestId('event')); };
  await checkScreens(page, [
    { name: 'calendar week with events', url: '/calendar', ready: calendar, open: async (p) => { await shows(p.getByTestId('week').getByTestId('event')); } },
    { name: 'calendar week, event selected', url: '/calendar', ready: calendar, open: async (p) => {
      await registration(p.getByTestId('week')).click();
      await shows(p.getByTestId('detail'));
    } },
    { name: 'calendar week picker open', url: '/calendar', ready: calendar, open: async (p) => { await p.getByTestId('range').click(); await shows(p.getByRole('listbox')); } },
    { name: 'calendar month with events', url: '/calendar', ready: calendar, open: toMonth },
    { name: 'calendar month with events, Vietnamese', url: '/calendar', ready: calendar, open: toMonth, lang: 'vi' },
    { name: 'calendar month, event selected', url: '/calendar', ready: calendar, open: async (p) => {
      await toMonth(p);
      await registration(p.getByTestId('month')).click();
      await shows(p.getByTestId('detail'));
    } },
    { name: 'notifications with items', url: '/notifications', ready: byTestId('read-all'), open: async (p) => { await shows(p.getByTestId('notification')); await shows(p.getByTestId('older')); } },
    { name: 'dashboard with notifications and dates', url: '/dashboard', ready: byTestId('donut'), open: async (p) => { await shows(p.locator('[data-test="unread-badge"]:visible')); } },
  ]);
});

test('program admin: curriculum and group-link import', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  await page.goto('/admin/curriculum');
  const rows = page.getByTestId('group-row');
  await expect(rows.first()).toBeVisible();
  const groupName = (await rows.first().getAttribute('data-group-name'))!;
  const otherGroupName = (await rows.nth(1).getAttribute('data-group-name'))!;
  await rows.first().getByTestId('group-open').click();
  const linked = (await page.getByTestId('group-panel').getByTestId('course-row').first().getAttribute('data-course'))!;
  const importHref = (await page.getByTestId('open-import').getAttribute('href'))!;
  const noteToggle = page.getByTestId('group-note-toggle');
  let noteGroupName = groupName;
  for (const row of await rows.all()) {
    await row.getByTestId('group-open').dispatchEvent('click');
    noteGroupName = (await row.getAttribute('data-group-name'))!;
    if (await noteToggle.count()) break;
  }

  const CURRICULUM = '/admin/curriculum';
  const curriculumSection = byTestId('groups-title');
  const group = (p: Page) => p.locator(`[data-test="group-row"][data-group-name="${attributeValue(groupName)}"]`);
  const panel = (p: Page) => p.getByTestId('group-panel');
  const openGroup = async (p: Page) => { await group(p).getByTestId('group-open').click(); await shows(panel(p).getByTestId('course-row')); };
  const inPanel = (testId: string, ruleDialog: string) => async (p: Page) => {
    await openGroup(p);
    await panel(p).getByTestId('course-open').first().click();
    await p.getByTestId('course-drawer').getByTestId(testId).click();
    await shows(p.getByTestId(ruleDialog));
  };

  await checkScreens(page, [
    { name: 'admin overview', url: '/admin/overview', ready: byTestId('overview-cohort') },
    { name: 'admin curriculum', url: CURRICULUM, ready: curriculumSection },
    { name: 'admin curriculum cohort dialog', url: CURRICULUM, ready: curriculumSection, open: opens('cohort-edit') },
    { name: 'admin curriculum add-group dialog', url: CURRICULUM, ready: curriculumSection, open: opens('add-group') },
    { name: 'admin curriculum add-group dialog, errors', url: CURRICULUM, ready: curriculumSection, open: savesEmpty('add-group') },
    { name: 'admin curriculum group edit dialog', url: CURRICULUM, ready: curriculumSection, open: async (p) => { await openGroup(p); await panel(p).getByTestId('group-edit').click(); await shows(dialog(p)); } },
    { name: 'admin curriculum delete-group confirmation', url: CURRICULUM, ready: curriculumSection, open: async (p) => { await openGroup(p); await panel(p).getByTestId('group-delete').click(); await shows(alertDialog(p)); } },
    { name: 'admin curriculum group note expanded', url: CURRICULUM, ready: curriculumSection, open: async (p) => {
      await p.locator(`[data-test="group-row"][data-group-name="${attributeValue(noteGroupName)}"]`).getByTestId('group-open').click();
      const toggle = p.getByTestId('group-note-toggle');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    } },
    { name: 'admin curriculum group panel with courses', url: CURRICULUM, ready: curriculumSection, open: openGroup },
    { name: 'admin curriculum group panel, course refused', url: CURRICULUM, ready: curriculumSection, open: async (p) => {
      await openGroup(p);
      await panel(p).getByTestId('link-code').fill('PA5UNKNOWN');
      await panel(p).getByTestId('link-submit').click();
      await shows(panel(p).getByRole('alert'));
    } },
    { name: 'admin curriculum group options dialog', url: CURRICULUM, ready: curriculumSection, open: async (p) => { await openGroup(p); await panel(p).getByTestId('edit-options').click(); await shows(dialog(p)); } },
    { name: 'admin curriculum prerequisites dialog', url: CURRICULUM, ready: curriculumSection, open: inPanel('edit-prerequisites', 'prerequisites-dialog') },
    { name: 'admin curriculum prerequisites dialog, error', url: CURRICULUM, ready: curriculumSection, open: async (p) => {
      await inPanel('edit-prerequisites', 'prerequisites-dialog')(p);
      const rule = p.getByTestId('prerequisites-dialog');
      await rule.getByTestId('prerequisite-state-list').check();
      await rule.getByTestId('prerequisite-codes').fill('');
      await rule.getByTestId('dialog-save').click();
      await shows(invalidIn(rule));
    } },
    { name: 'admin curriculum offering terms dialog', url: CURRICULUM, ready: curriculumSection, open: inPanel('edit-terms', 'terms-dialog') },
    { name: 'admin curriculum registration rule dialog', url: CURRICULUM, ready: curriculumSection, open: async (p) => {
      await inPanel('edit-registration', 'registration-dialog')(p);
      const rule = p.getByTestId('registration-dialog');
      await rule.getByTestId('has-earliest').check();
      await rule.getByTestId('has-credit-minimum').check();
      await shows(rule.getByTestId('credits'));
    } },
    { name: 'admin curriculum remove-course confirmation', url: CURRICULUM, ready: curriculumSection, open: async (p) => {
      await openGroup(p);
      await panel(p).getByTestId('unlink-course').first().click();
      await shows(alertDialog(p));
    } },
    { name: 'admin curriculum program edit dialog', url: CURRICULUM, ready: curriculumSection, open: opens('program-edit') },
    { name: 'admin curriculum new-cohort dialog', url: CURRICULUM, ready: curriculumSection, open: opens('cohort-add') },
    { name: 'admin curriculum new-cohort dialog, errors', url: CURRICULUM, ready: curriculumSection, open: savesEmpty('cohort-add') },
    { name: 'admin curriculum cohort list open', url: CURRICULUM, ready: curriculumSection, open: opens('admin-cohort', (p) => p.getByRole('listbox')) },
    { name: 'admin import', url: '/admin/import', ready: byTestId('import-program') },
    { name: 'admin import group links, example rows', url: importHref, ready: byTestId('import-program'), open: async (p) => {
      await uploadCsv(p, ['Nhóm thử ZZ,ZZ101', 'Nhóm thử ZZ,ZZ102']);
      await shows(p.getByTestId('import-file-problem'));
    } },
    { name: 'admin import group links preview, valid rows', url: importHref, ready: byTestId('import-program'), open: (p) =>
      previewCsv(p, [`${csvCell(groupName)},${linked}`, `${csvCell(otherGroupName)},${linked}`], 'import-row') },
    { name: 'admin import group links preview, row errors', url: importHref, ready: byTestId('import-program'), open: (p) =>
      previewCsv(p, [`${csvCell(`${MARK} no such group`)},CS251`, `${csvCell(groupName)},PA5UNKNOWN`], 'import-error') },
  ]);
});

test('program admin: academic calendar', async ({ page }) => {
  await makeAdmin(page, 'program_admin');
  const CALENDAR = '/admin/calendar';
  const calendarSection = byTestId('events-title');
  const registrationRow = (p: Page) => p.locator('[data-test="event-row"][data-kind="registration"]').first();
  await checkScreens(page, [
    { name: 'admin calendar with events', url: CALENDAR, ready: calendarSection, open: async (p) => { await shows(p.getByTestId('event-row')); } },
    { name: 'admin calendar add dialog', url: CALENDAR, ready: calendarSection, open: opens('add-event') },
    { name: 'admin calendar add dialog, errors', url: CALENDAR, ready: calendarSection, open: savesEmpty('add-event') },
    { name: 'admin calendar edit dialog', url: CALENDAR, ready: calendarSection, open: async (p) => { await registrationRow(p).getByTestId('event-edit').click(); await shows(dialog(p)); } },
    { name: 'admin calendar delete confirmation', url: CALENDAR, ready: calendarSection, open: async (p) => { await registrationRow(p).getByTestId('event-delete').click(); await shows(alertDialog(p)); } },
  ]);
});

test('catalog maintainer: course dialogs and catalog import', async ({ page }) => {
  await makeAdmin(page, 'catalog_maintainer');
  const cs251 = await withFixtureDatabase(async (db) => {
    const { rows } = await db.query<Record<string, string | number | null>>(
      'SELECT code, name_vi, credits, theory_periods, lab_periods, exercise_periods, project_periods FROM courses WHERE code = $1',
      ['CS251'],
    );
    return rows[0]!;
  });
  const updateRow = [cs251.code, csvCell(cs251.name_vi ?? null), csvCell('Synthetic proposed English name'), cs251.credits, cs251.theory_periods, cs251.lab_periods, cs251.exercise_periods, cs251.project_periods]
    .map((cell) => (cell === null || cell === undefined ? '' : String(cell)))
    .join(',');
  const CATALOG = '/admin/catalog';
  const catalogSection = heading('Shared course catalog', ADMIN_SECTION_LEVEL);
  const IMPORT = '/admin/import?type=catalog_courses';
  const find = async (p: Page, code: string) => { await p.getByTestId('catalog-code').fill(code); await p.getByTestId('catalog-find').click(); };
  const course = async (p: Page) => { await find(p, 'CS251'); await shows(p.getByTestId('catalog-course')); };
  const editDialog = async (p: Page) => { await course(p); await p.getByTestId('catalog-edit').click(); await shows(dialog(p)); };
  await checkScreens(page, [
    { name: 'admin catalog', url: CATALOG, ready: catalogSection },
    { name: 'admin catalog add dialog', url: CATALOG, ready: catalogSection, open: opens('catalog-add') },
    { name: 'admin catalog add dialog, errors', url: CATALOG, ready: catalogSection, open: async (p) => {
      await p.getByTestId('catalog-add').click();
      await dialog(p).getByTestId('course-code').fill('PA5A11YERR');
      await dialog(p).getByTestId('course-credits').fill('0');
      await dialog(p).getByTestId('course-theoryPeriods').fill('1.5');
      await dialog(p).getByTestId('course-nameEn').fill('A'.repeat(256));
      await dialog(p).getByTestId('dialog-save').click();
      await shows(invalidIn(dialog(p)));
    } },
    { name: 'admin catalog course found', url: CATALOG, ready: catalogSection, open: course },
    { name: 'admin catalog course not found', url: CATALOG, ready: catalogSection, open: async (p) => { await find(p, 'ZZ999'); await shows(p.getByTestId('catalog-not-found')); } },
    { name: 'admin catalog edit dialog', url: CATALOG, ready: catalogSection, open: editDialog },
    { name: 'admin catalog edit impact review', url: CATALOG, ready: catalogSection, open: async (p) => {
      await editDialog(p);
      await dialog(p).getByTestId('course-nameEn').fill('Synthetic proposed English name');
      await dialog(p).getByTestId('dialog-save').click();
      await shows(dialog(p).getByTestId('impact-review'));
    } },
    { name: 'admin catalog delete confirmation', url: CATALOG, ready: catalogSection, open: async (p) => { await course(p); await p.getByTestId('catalog-delete').click(); await shows(alertDialog(p)); } },
    { name: 'admin import, catalog', url: IMPORT, ready: byTestId('import-template') },
    { name: 'admin import catalog preview, valid rows', url: IMPORT, ready: byTestId('import-template'), open: (p) =>
      previewCsv(p, [`PA5A11Y01,${csvCell('Học phần thử a11y')},${csvCell('Synthetic a11y course')},3,30,0,0,0`, updateRow], 'import-row') },
    { name: 'admin import catalog preview, row errors', url: IMPORT, ready: byTestId('import-template'), open: (p) =>
      previewCsv(p, ['PA5INVALID,Synthetic course,,minus one,30,0,0,0', 'bad code!,Synthetic course,,3,0,0,0,0'], 'import-error') },
  ]);
});

test('access manager: search results, grants and dialogs', async ({ page }) => {
  const managerId = await makeAdmin(page, 'access_manager');
  const plain = await createAccessRecipient(page);
  const granted = await createAccessRecipient(page);
  const findUser = async (p: Page, id: string) => {
    await p.getByTestId('access-user-id').fill(id);
    await p.getByTestId('access-find').click();
    await expect(p.getByTestId('access-shown-id')).toHaveText(id, { timeout: STATE_TIMEOUT_MS });
  };
  await page.goto('/admin/access');
  await findUser(page, granted);
  await page.getByTestId('access-program').click();
  await page.getByRole('option', { name: /^APCS/ }).click();
  await page.getByTestId('access-grant-program').click();
  await expect(page.getByTestId('access-program-grant')).toContainText('APCS');
  await page.getByTestId('access-grant-catalog_maintainer').click();
  await expect(page.getByTestId('access-global-catalog_maintainer')).toHaveAttribute('data-state', 'held');
  const ACCESS = '/admin/access';
  const accessSection = heading('User permissions', ADMIN_SECTION_LEVEL);
  await checkScreens(page, [
    { name: 'admin access', url: ACCESS, ready: accessSection },
    { name: 'admin access user without grants', url: ACCESS, ready: accessSection, open: (p) => findUser(p, plain) },
    { name: 'admin access user with grants', url: ACCESS, ready: accessSection, open: (p) => findUser(p, granted) },
    { name: 'admin access own account', url: ACCESS, ready: accessSection, open: async (p) => { await findUser(p, managerId); await shows(p.getByTestId('access-own')); } },
    { name: 'admin access program list open', url: ACCESS, ready: accessSection, open: async (p) => { await findUser(p, plain); await p.getByTestId('access-program').click(); await shows(p.getByRole('listbox')); } },
    { name: 'admin access revoke confirmation', url: ACCESS, ready: accessSection, open: async (p) => { await findUser(p, granted); await p.getByTestId('access-revoke-program').click(); await shows(alertDialog(p)); } },
    { name: 'admin access lookup refused', url: ACCESS, ready: accessSection, open: async (p) => {
      await p.getByTestId('access-user-id').fill('not-a-user-id');
      await p.getByTestId('access-find').click();
      await shows(p.getByTestId('access-refused'));
    } },
    { name: 'admin access add program dialog', url: ACCESS, ready: accessSection, open: opens('program-add') },
    { name: 'admin access add program dialog, errors', url: ACCESS, ready: accessSection, open: savesEmpty('program-add') },
  ]);
});
