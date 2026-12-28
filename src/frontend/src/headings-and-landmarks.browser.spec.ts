import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { NO_GRANTS } from './admin/testing/fixtures.js';
import { ADVISOR_MESSAGES } from './advisor/messages.js';
import { CHECKED_ANSWER, CONSENTED } from './advisor/testing/fixtures.js';
import App from './App.vue';
import { AUDIT_MESSAGES } from './audit/messages.js';
import { degreeAudit } from './audit/testing/fixtures.js';
import { GUIDE_MESSAGES } from './guides/messages.js';
import { ONBOARDING_MESSAGES } from './onboarding/messages.js';
import { SHARING_MESSAGES } from './sharing/messages.js';
import { NOT_STARTED } from './onboarding/api.js';
import type { PlanTerm } from './plans/api.js';
import { PLANNER_MESSAGES } from './plans/messages.js';
import { course, CURRICULUM, plan, PLAN_ID, report, summary } from './plans/testing/fixtures.js';
import type { SharedPlan } from './sharing/api.js';
import './styles.css';
import { axeFindings } from './testing/axe.js';
import { mockApi, status } from './testing/fetch.js';
import { setup } from './testing/signed-in.js';

const DESKTOP = 1280;
const PHONE = 360;
const HEIGHT = 800;
const STATE_TIMEOUT_MS = 5_000;
const STRUCTURE_RULES = ['heading-order', 'aria-allowed-role'];
const LANDMARK_ROLES = ['banner', 'navigation', 'main', 'complementary'] as const;
const TOKEN = 'q3T0c6mJm0mB1bqT8mWl2k0E1e8b6Zb1K3w1r5yX9aA';
const QUESTION = 'Học kỳ chính được đăng ký tối đa bao nhiêu tín chỉ?';
const TERM_ROW = '[data-test^="term-"][role="listitem"]';
const NO_AUDIT = status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' });

const SHELL = { 'GET /admin/grants': NO_GRANTS, 'GET /notifications/unread-count': { unread: 0 } };

const SAVED: PlanTerm[] = [
  { term: { year: 2026, number: 1 }, placements: [course('ZZ101'), course('ZZ102')] },
  { term: { year: 2026, number: 2 }, placements: [course('ZZ201')] },
];

const SHARED_WITHOUT_COVERAGE: SharedPlan = {
  name: 'Kế hoạch thử được chia sẻ',
  ownerName: 'Sinh viên thử',
  curriculum: {
    code: 'APCS2024',
    cohortYear: 2024,
    nameVi: 'CTĐT thử khóa 2024',
    nameEn: null,
    program: { code: 'APCS', nameVi: 'Chương trình thử', nameEn: null },
  },
  updatedAt: '2026-11-25T14:20:00.000Z',
  terms: [
    {
      term: { year: 2026, number: 1 },
      kind: 'main',
      credits: 4,
      caps: { min: 10, max: 22 },
      placements: [{ kind: 'course', courseCode: 'ZZ101', nameVi: 'Nhập môn thử', nameEn: null, credits: 4, requirementGroupName: null, requirementGroupNameEn: null }],
    },
  ],
  issues: [],
  issueCodesNotShown: [],
};

interface Screen {
  name: string;
  path: string;
  routes: Record<string, unknown>;
  ready: string;
  signedIn?: boolean;
  open?: () => Promise<void>;
}

const shown = (selector: string) => expect.poll(() => document.querySelectorAll(selector).length, { timeout: STATE_TIMEOUT_MS }).toBeGreaterThan(0);

async function askTheAdvisor(): Promise<void> {
  await userEvent.fill(document.querySelector<HTMLTextAreaElement>('[data-test="question"]')!, QUESTION);
  await userEvent.click(document.querySelector<HTMLButtonElement>('[data-test="send"]')!);
  await shown('[data-test="answer"] .source');
}

async function openEveryGroup(): Promise<void> {
  for (const summary of document.querySelectorAll<HTMLElement>('[data-test="group"] > summary')) summary.click();
  await shown('[data-test="band"]');
}

const AUDIT: Screen = {
  name: 'degree audit',
  path: '/audit',
  routes: { ...SHELL, 'GET /users/me/audit': degreeAudit() },
  ready: '[data-test="conditions-not-checked"]',
};

const SHARED_PLAN_ROUTE = { [`GET /shared-plans/${TOKEN}`]: SHARED_WITHOUT_COVERAGE };

const SHARED_FOR_A_VISITOR: Screen = {
  name: 'shared plan without coverage, for a visitor',
  path: `/shared/${TOKEN}`,
  routes: SHARED_PLAN_ROUTE,
  ready: TERM_ROW,
  signedIn: false,
};

const ADVISOR_ANSWER: Screen = {
  name: 'advisor answer',
  path: '/advisor',
  routes: { ...SHELL, 'GET /advisor/consent': CONSENTED, 'POST /advisor/ask': CHECKED_ANSWER },
  ready: '[data-test="send"]',
  open: askTheAdvisor,
};

const SCREENS: Screen[] = [
  AUDIT,
  { name: 'shared plan without coverage, for its owner', path: `/shared/${TOKEN}`, routes: { ...SHELL, ...SHARED_PLAN_ROUTE }, ready: TERM_ROW },
  SHARED_FOR_A_VISITOR,
  ADVISOR_ANSWER,
  {
    name: 'dashboard with its groups open',
    path: '/dashboard',
    routes: {
      ...SHELL,
      'GET /users/me/audit': degreeAudit(),
      'GET /plans': { plans: [] },
      'GET /notifications': { notifications: [], nextBefore: null },
      'GET /academic-calendar': { events: [] },
      'GET /users/me/onboarding': NOT_STARTED,
    },
    ready: '[data-test="group"] > summary',
    open: openEveryGroup,
  },
  {
    name: 'plan editor',
    path: `/plans/${PLAN_ID}`,
    routes: {
      ...SHELL,
      [`GET /plans/${PLAN_ID}`]: plan(SAVED),
      [`GET /plans/${PLAN_ID}/issues`]: report(),
      'GET /programs/APCS/curricula/2024': CURRICULUM,
      'GET /users/me/transcript': { rows: [] },
      'GET /plans': { plans: [summary()] },
      'GET /users/me/audit': NO_AUDIT,
    },
    ready: TERM_ROW,
  },
];

let wrapper: VueWrapper | undefined;
let host: HTMLDivElement | undefined;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  wrapper?.unmount();
  host?.remove();
  wrapper = host = undefined;
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

async function open(screen: Screen, width: number): Promise<void> {
  await page.viewport(width, HEIGHT);
  mockApi(screen.routes);
  const { pinia, router } = await setup(screen.path, { signedIn: screen.signedIn ?? true });
  host = document.createElement('div');
  document.body.append(host);
  wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await shown(screen.ready);
  await screen.open?.();
}

const landmarks = () => Object.fromEntries(LANDMARK_ROLES.map((role) => [role, page.getByRole(role).elements().length]));

describe.each([DESKTOP, PHONE])('at %i px', (width) => {
  it.each(SCREENS)('keeps the heading levels in order and every role allowed on the $name', async (screen) => {
    await open(screen, width);
    expect(await axeFindings(STRUCTURE_RULES)).toEqual([]);
  });

  it('gives a signed-in screen one banner, one navigation and one main, and no complementary landmark', async () => {
    await open(AUDIT, width);
    expect(landmarks()).toEqual({ banner: 1, navigation: 1, main: 1, complementary: 0 });
  });
});

const levelTwoHeading = (name: string) => page.getByRole('heading', { level: 2, name, exact: true });

describe('the headings that name what follows them', () => {
  it('heads the graduation card and names the card after its heading', async () => {
    await open(AUDIT, DESKTOP);
    await expect.element(levelTwoHeading(AUDIT_MESSAGES.vi.graduation)).toBeInTheDocument();
    await expect.element(page.getByRole('region', { name: AUDIT_MESSAGES.vi.graduation, exact: true })).toBeInTheDocument();
  });

  it('heads a shared plan’s terms and names their list after the heading', async () => {
    await open(SHARED_FOR_A_VISITOR, DESKTOP);
    await expect.element(levelTwoHeading(PLANNER_MESSAGES.vi.termsLabel)).toBeInTheDocument();
    await expect.element(page.getByRole('list', { name: PLANNER_MESSAGES.vi.termsLabel, exact: true })).toBeInTheDocument();
  });

  it('heads each advisor answer with the question it answers', async () => {
    await open(ADVISOR_ANSWER, DESKTOP);
    await expect.element(levelTwoHeading(`${ADVISOR_MESSAGES.vi.youAsked}: ${QUESTION}`)).toBeInTheDocument();
  });
});


describe.each([
  { path: '/guides/zz-guide', name: GUIDE_MESSAGES.vi.guides, endpoint: 'GET /guides/zz-guide', signedIn: false, ready: '.guide-page' },
  { path: `/shared/${TOKEN}`, name: SHARING_MESSAGES.vi.sharedPlanTitle, endpoint: `GET /shared-plans/${TOKEN}`, signedIn: false, ready: '.shared-plan-page' },
  { path: '/onboarding', name: ONBOARDING_MESSAGES.vi.title, endpoint: 'GET /programs', signedIn: true, ready: '.wizard-body' },
])('$path', ({ path, name, endpoint, signedIn, ready }) => {
  it('has a level-one heading while loading and after a load failure (#654)', async () => {
    let fail!: (response: Response) => void;
    const waiting = new Promise<Response>((resolve) => (fail = resolve));
    const fetch = mockApi({ ...SHELL, 'GET /users/me/onboarding': NOT_STARTED, [endpoint]: () => waiting });
    const { pinia, router } = await setup(path, { signedIn, onboarded: null });
    wrapper = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } });
    const heading = page.getByRole('heading', { level: 1, name, exact: true });
    await shown(ready);
    await expect.poll(() => fetch.mock.calls.some(([input]) => String(input).endsWith(endpoint.slice('GET '.length)))).toBe(true);
    try {
      expect(heading.elements()).toHaveLength(1);
    } finally {
      fail(new Response(null, { status: 503 }));
    }
    await shown(`${ready} [role="alert"]`);
    await expect.element(heading).toBeVisible();
  });
});
