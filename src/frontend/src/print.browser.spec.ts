import './styles.css';
import './forced-colours.css';
import { mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { NO_GRANTS } from './admin/testing/fixtures.js';
import App from './App.vue';
import { AUDIT_MESSAGES } from './audit/messages.js';
import { degreeAudit, GROUP_A } from './audit/testing/fixtures.js';
import { calendar } from './calendar/testing/fixtures.js';
import { course, CURRICULUM, issue, plan, PLAN_ID, report, summary } from './plans/testing/fixtures.js';
import type { Theme } from './shell/theme.js';
import { mockApi } from './testing/fetch.js';
import { emulatePrint } from './testing/print-media.js';
import { setup } from './testing/signed-in.js';

const DESKTOP = 1280;
const PHONE = 412;
const HEIGHT = 800;
const IN_VIETNAM = new Date('2026-11-12T03:00:00Z');
const NOW = { year: 2026, number: 1 as const };
const PLANNED = { year: 2026, number: 3 as const };
const EDITOR = `/plans/${PLAN_ID}`;
const PAINT = ['color', 'background-color', 'background-image', 'border-top-color', 'box-shadow', 'fill', 'stroke'] as const;

function studentAudit() {
  const audit = degreeAudit();
  const past = audit.terms[0]!;
  past.attempts.push({ code: 'ZZ202', name: 'Học phần thử', result: 'graded', grade: 4.5, passed: false, inProgress: false, credits: 4, requirementGroupId: GROUP_A });
  audit.terms.push({ ...past, term: NOW, average: null, attempts: [{ code: 'ZZ414', name: 'Học phần thử', result: 'in_progress', grade: null, passed: false, inProgress: true, credits: 4, requirementGroupId: GROUP_A }], capViolations: [], inProgressCourseCodes: ['ZZ414'] });
  return audit;
}

const SHORT_GROUP = { id: GROUP_A, name: 'Nhóm thử', nameEn: null, kind: 'elective' as const, requiredCredits: 4, credits: 0, remainingCredits: 4, met: false };

const ROUTES = {
  'GET /admin/grants': NO_GRANTS,
  'GET /health': { status: 'ok', database: 'up' },
  'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
  'GET /notifications/unread-count': { unread: 1 },
  'GET /academic-calendar': calendar(),
  'GET /plans': { plans: [summary()] },
  [`GET ${EDITOR}`]: plan([{ term: PLANNED, placements: [course('ZZ102'), course('ZZ202')] }]),
  [`GET ${EDITOR}/issues`]: report({
    coverage: { ...report().coverage, groups: [SHORT_GROUP] },
    terms: [{ term: PLANNED, kind: 'main', credits: 4, caps: { min: 9, max: 22 } }],
    issues: [issue({ code: 'prerequisite_not_met', kind: 'violation', term: PLANNED, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] }), issue({ code: 'load_below_minimum', kind: 'flag', term: PLANNED, credits: 4, limit: 9 })],
  }),
  'GET /programs/APCS/curricula/2024': CURRICULUM,
  'GET /users/me/transcript': { rows: [] },
  'GET /users/me/audit': studentAudit(),
};

let host: HTMLDivElement;
let wrapper: VueWrapper | undefined;

async function print(path: string, ready: string): Promise<void> {
  mockApi(ROUTES);
  const { pinia, router } = await setup(path);
  wrapper = mount(App, { attachTo: host, global: { plugins: [pinia, router] } });
  await expect.poll(() => document.querySelector(ready)).not.toBeNull();
  await emulatePrint(true);
}

const useTheme = (theme: Theme) => { document.documentElement.dataset.theme = theme; };
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const named = (el: Element) => `${el.tagName.toLowerCase()}.${el.getAttribute('class') ?? ''}`;
const printed = (selector: string) => all(selector).filter((el) => el.checkVisibility()).map(named);
const style = (selector: string, property: string, pseudo?: string) => all(selector).map((el) => getComputedStyle(el, pseudo).getPropertyValue(property));
const paint = () => all('body, #main, #main *').map((el) => `${named(el)}: ${PAINT.map((property) => getComputedStyle(el).getPropertyValue(property)).join(' ')}`);
const top = (selector: string) => all(selector)[0]!.getBoundingClientRect().top;

describe('the printed page', () => {
  beforeEach(async () => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem('oc-dashboard-intro', '1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(IN_VIETNAM);
    await page.viewport(DESKTOP, HEIGHT);
    host = document.body.appendChild(document.createElement('div'));
    host.id = 'app';
  });

  afterEach(async () => {
    await emulatePrint(false);
    wrapper?.unmount();
    wrapper = undefined;
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['/audit', '#graduation'],
    ['/dashboard', '.db-term .todo'],
    ['/calendar', '.cal-ev'],
    [EDITOR, '.vitem'],
  ])('has the same colours from either theme on %s', async (path, ready) => {
    await print(path, ready);
    useTheme('light');
    const light = paint();
    useTheme('dark');
    expect(paint()).toEqual(light);
  });

  it.each([DESKTOP, PHONE])('leaves out the frame and the buttons of a %i px screen', async (width) => {
    await page.viewport(width, HEIGHT);
    await print('/dashboard', '.db-term');
    const main = document.getElementById('main')!;
    expect(all('body *').filter((el) => !main.contains(el) && !el.contains(main) && el.checkVisibility()).map(named)).toEqual([]);
    expect(main.getBoundingClientRect()).toMatchObject({ left: 0, top: 0, width });
    expect(printed('.db-scrub button:not(.lb), .chev')).toEqual([]);
    expect(printed('.db-scrub .lb')).toHaveLength(1);
  });

  it('leaves out page buttons and the search but keeps the averages of the terms', async () => {
    await print('/grades', 'table.grades');
    expect(printed('.btn, .filters')).toEqual([]);
    expect(printed('[data-test="grade-term-average"]')).not.toEqual([]);
  });

  it('keeps the marks for state and group, and no other background', async () => {
    await print('/dashboard', '.db-term .todo');
    for (const mark of ['.progress-track', '.progress-part', '.db-legend i', '.glyph', '.code.c', '.db-term .cells i', '.db-terms-key i']) {
      expect(new Set(style(mark, 'print-color-adjust')), mark).toEqual(new Set(['exact']));
    }
    for (const box of ['body', '.card', '.db-stat', '.db-attn a']) {
      expect(new Set(style(box, 'print-color-adjust')), box).toEqual(new Set(['economy']));
    }
  });

  it('draws the in-progress squares of a term and keeps each term whole', async () => {
    await print('/dashboard', '.db-term .todo');
    const hatched = style('.db-term .cells i.cur', 'background-image');
    expect(hatched.length).toBeGreaterThan(0);
    expect(hatched).not.toContain('none');
    expect(new Set(style('.db-term', 'break-inside'))).toEqual(new Set(['avoid']));
  });

  it('says in words what the dashboard strip says in colour', async () => {
    await print('/dashboard', '.db-term .todo');
    expect(printed('.term-course-labels')).not.toEqual([]);
    await emulatePrint(false);
    expect(printed('.term-course-labels')).toEqual([]);
  });

  it('keeps a row, a card and a term on one page', async () => {
    await print('/audit', '#graduation');
    expect(new Set(style('.card, .table tr, .au-conditions li', 'break-inside'))).toEqual(new Set(['avoid']));
  });

  it('prints what the school checks and how the audit is worked out, which the screen keeps behind a button', async () => {
    await print('/audit', '#graduation');
    const parts = ['[data-test="conditions-not-checked"]', '[data-test="basis"]'];
    for (const part of parts) expect(printed(part), part).toHaveLength(1);
    const text = AUDIT_MESSAGES.vi;
    const paper = all('[data-test="basis-print"]')[0]!.innerText;
    for (const words of [text.notCheckedTitle, text.conditions.foreign_language_standard!, text.conditions.study_time_limit!, text.basisTitle, text.average, 'QĐ 1175/QĐ-KHTN Điều 17.3.d']) expect(paper).toContain(words);
    await emulatePrint(false);
    for (const part of parts) expect(printed(part), part).toEqual([]);
  });

  it('prints a plan as its terms, then the problems found', async () => {
    localStorage.setItem('oc-planner-rail', 'closed');
    await print(EDITOR, '.vitem');
    expect(printed('[data-test="tray"], .course-controls, .add-row, .next-place, .back-link, .plan-tabs, .panel-toggles')).toEqual([]);
    expect(printed('.rows .trow')).toHaveLength(2);
    expect(printed('.vitem')).toHaveLength(2);
    expect(printed('[data-test="term-status"]')).toHaveLength(1);
    expect(style('.planner-layout', 'display')).toEqual(['block']);
    expect(top('[data-test="issues-panel"]')).toBeGreaterThan(top('.rows'));
    expect(new Set(style('.ptile .code.c', 'print-color-adjust'))).toEqual(new Set(['exact']));
  });

  it('names the groups of a plan on paper and leaves out the saved mark', async () => {
    await print(EDITOR, '.vitem');
    expect(printed('.cov-list li')).not.toEqual([]);
    expect(printed('[data-test="save-state"]')).toEqual([]);
  });

  it('ends each card inside the page, because paper cuts off a rounded-up last pixel', async () => {
    await print('/audit', '#graduation');
    expect(Math.max(...all('#main .card').map((card) => card.getBoundingClientRect().right))).toBeLessThan(DESKTOP);
  });

  it('keeps the name of a term on one line', async () => {
    await print('/audit', '#graduation');
    expect(new Set(style('.au-term-name b', 'white-space'))).toEqual(new Set(['nowrap']));
  });

  it('keys the term squares above them, and shows the term as words, not a control', async () => {
    await print('/dashboard', '.db-term .todo');
    expect(top('.db-terms-key')).toBeLessThan(top('.db-terms'));
    expect(style('.db-scrub', 'border-top-width')).toEqual(['0px']);
  });
});
