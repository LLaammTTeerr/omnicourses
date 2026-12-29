import { mount } from '@vue/test-utils';
import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { RouterView } from 'vue-router';
import { LANG_STORAGE_KEY } from '../locale.js';
import { CURRICULUM } from '../plans/testing/fixtures.js';
import '../fonts.css';
import '../styles.css';
import { mockApi } from '../testing/fetch.js';
import { setup } from '../testing/signed-in.js';

const CURRICULUM_WITH_EDGE = {
  ...CURRICULUM,
  requirementGroups: CURRICULUM.requirementGroups.map((group) => ({
    ...group,
    courses: group.courses.map((course) => course.code === 'ZZ102' ? { ...course, prerequisites: ['ZZ101'] } : course),
  })),
};

afterEach(() => {
  localStorage.removeItem(LANG_STORAGE_KEY);
});

it('stacks the prerequisite graph on a phone, both courses whole, and suggests scrolling only while it overflows', async () => {
  const desktopWidth = 1280;
  const phoneWidth = 360;
  const shortHeight = 400;
  const viewportHeight = 800;
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  await page.viewport(desktopWidth, viewportHeight);
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });
  await page.getByRole('tab', { name: 'Prerequisite graph' }).click();
  const region = page.getByRole('region', { name: 'Prerequisite graph' });
  await expect.element(region).toBeVisible();
  const hint = () => document.getElementById(region.element().getAttribute('aria-describedby')!)?.textContent;
  expect(hint()).not.toContain('Scroll to see more');
  expect(hint()).not.toContain('scroll to see more');

  await page.viewport(phoneWidth, viewportHeight);
  const box = (code: string) => document.querySelector(`[data-test="graph-node-${code}"]`)!.getBoundingClientRect();
  await expect.poll(() => box('ZZ102').top).toBeGreaterThan(box('ZZ101').bottom);
  for (const code of ['ZZ101', 'ZZ102']) {
    expect(box(code).left).toBeGreaterThanOrEqual(0);
    expect(box(code).right).toBeLessThanOrEqual(phoneWidth);
  }
  expect(hint()).not.toContain('Scroll to see more');

  await page.viewport(phoneWidth, shortHeight);
  await expect.poll(hint).toContain('Scroll to see more');
  await page.viewport(desktopWidth, viewportHeight);
  await expect.poll(hint).not.toContain('Scroll to see more');
});

it('focuses the List tab after Back from a focused graph node', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  const { router, pinia } = await setup('/explorer?course=ZZ102');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });

  await page.getByRole('tab', { name: 'Prerequisite graph' }).click();
  const node = page.getByRole('button', { name: /ZZ102/ });
  await expect.element(node).toBeVisible();
  (node.element() as HTMLElement).focus();
  expect(document.activeElement).toBe(node.element());

  router.back();
  const list = page.getByRole('tab', { name: 'List' });
  await expect.element(list).toHaveAttribute('aria-selected', 'true');
  expect(document.activeElement).toBe(list.element());
});

it('plays the entrance of the groups and the drawing of the graph once, not again after a filter or a tab switch', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
  });
  const entered = new Set<string>();
  const watching = new MutationObserver(() => {
    if (document.querySelector('.ex-group.list-enter-active')) entered.add('groups');
    if (document.querySelector('.graph-canvas.drawing')) entered.add('graph');
  });
  watching.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia], stubs: { transition: false } } });
  await expect.poll(() => entered.has('groups')).toBe(true);
  await expect.poll(() => document.querySelector('.ex-group.list-enter-active')).toBeNull();
  const graphTab = page.getByRole('tab', { name: 'Prerequisite graph' });
  await graphTab.click();
  await expect.poll(() => entered.has('graph')).toBe(true);
  await expect.poll(() => document.querySelector('.graph-canvas.drawing')).toBeNull();
  entered.clear();

  await page.getByRole('tab', { name: 'List' }).click();
  await page.getByRole('combobox', { name: 'Filter by group' }).click();
  await page.getByRole('option').nth(1).click();
  await expect.poll(() => document.querySelectorAll('.ex-groups')).toHaveLength(1);
  await graphTab.click();
  await expect.element(page.getByRole('region', { name: 'Prerequisite graph' })).toBeVisible();
  watching.disconnect();
  expect([...entered]).toEqual([]);
});

it('closes the course drawer on a press outside it', async () => {
  localStorage.setItem(LANG_STORAGE_KEY, 'en');
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': CURRICULUM_WITH_EDGE,
    'GET /programs/APCS/curricula/2024/standing': { courses: [] },
    'GET /courses/ZZ102': { ...CURRICULUM_WITH_EDGE.requirementGroups.flatMap((group) => group.courses).find((course) => course.code === 'ZZ102')!, memberships: [] },
  });
  await page.viewport(1280, 800);
  const { router, pinia } = await setup('/explorer');
  mount(RouterView, { attachTo: document.body, global: { plugins: [router, pinia] } });
  const tile = page.getByRole('button', { name: /ZZ102/ });
  await tile.click();
  await expect.element(page.getByRole('dialog')).toBeVisible();
  await userEvent.click(document.documentElement, { position: { x: 10, y: 10 } });
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  await expect.element(tile).toHaveFocus();
});

const PLAIN = { prerequisites: [], offeringTerms: null, registrationRule: null, theoryPeriods: 45, labPeriods: 0, exercisePeriods: null, projectPeriods: null, credits: 4 };
const STANDINGS = [
  { code: 'ZZ101', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] },
  { code: 'ZZ102', transcriptStatus: null, readiness: null, missingPrerequisites: [] },
  { code: 'ZZ103', transcriptStatus: 'in_progress', readiness: null, missingPrerequisites: [] },
  { code: 'ZZ104', transcriptStatus: 'failed', readiness: 'locked', missingPrerequisites: ['ZZ102'] },
  { code: 'ZZ105', transcriptStatus: null, readiness: 'locked', missingPrerequisites: ['ZZ102', 'ZZ103'] },
  { code: 'ZZ106', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
];
const LONGEST_NAMES: Record<string, { vi: string; en: string }> = {
  ZZ101: { vi: 'Lý thuyết game, hệ thống đa tác nhân và thuật toán xã hội', en: 'Game Theory, Multi-Agent and Social Algorithms' },
  ZZ103: { vi: 'Phát triển ứng dụng trên thiết bị di động', en: 'Applied Statistics for Engineers and Scientists II' },
  ZZ105: { vi: 'Kinh tế mở, khởi nghiệp và giáo dục', en: 'Open Economy, Entrepreneurship and Education' },
};
const COURSES = STANDINGS.map(({ code }) => ({ ...PLAIN, code, nameVi: LONGEST_NAMES[code]?.vi ?? 'Môn thử', nameEn: LONGEST_NAMES[code]?.en ?? 'Test course', ...(code === 'ZZ106' && { prerequisites: ['ZZ101'] }) }));
const [FIRST_GROUP] = CURRICULUM.requirementGroups;
const GROUPS = [
  { ...FIRST_GROUP!, id: 'zz-core', name: 'Nhóm bắt buộc thử', nameEn: 'Test core', kind: 'compulsory', creditsTotal: 24, creditsTotalMin: null, courses: COURSES },
  { ...FIRST_GROUP!, id: 'zz-elective', name: 'Nhóm tự chọn thử', nameEn: 'Test choice', kind: 'elective', creditsTotal: null, creditsTotalMin: 12, courses: COURSES },
];

const MANY_GROUPS = Array.from({ length: 12 }, (_, i) => ({ ...GROUPS[1]!, id: `zz-choice-${i}`, name: `Nhóm ${i}`, nameEn: `Test choice ${i}` }));

async function openEveryState(width: number, lang: 'vi' | 'en', groups: readonly unknown[] = GROUPS): Promise<void> {
  localStorage.setItem(LANG_STORAGE_KEY, lang);
  mockApi({
    'GET /programs': { programs: [{ ...CURRICULUM.program, cohortYears: [2024], offeredCohortYears: [2024] }] },
    'GET /programs/APCS/curricula/2024': { ...CURRICULUM, requirementGroups: groups },
    'GET /programs/APCS/curricula/2024/standing': { courses: STANDINGS },
  });
  await page.viewport(width, 800);
  const { router, pinia } = await setup('/explorer');
  const frame = document.createElement('div');
  frame.className = 'frame-app';
  document.body.append(frame);
  mount(RouterView, { attachTo: frame, global: { plugins: [router, pinia] } });
  await expect.poll(() => document.querySelectorAll('.ex-group .course-tile').length).toBe(COURSES.length * groups.length);
  await document.fonts.ready;
}
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const boxesOf = (elements: readonly HTMLElement[]) =>
  elements.map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height].map(Math.round);
  });

it.each([[1280, 'vi'], [1280, 'en'], [390, 'vi'], [390, 'en']] as const)('draws a tile of every state at one height, with its words whole, at %i px in %s', async (width, lang) => {
  await openEveryState(width, lang);
  const tiles = all('.ex-group .course-tile');
  expect(new Set(tiles.map((tile) => tile.querySelector('[data-state]')!.getAttribute('data-state')))).toEqual(new Set(['passed', 'notTaken', 'inProgress', 'failed', 'locked']));
  expect([...new Set(tiles.map((tile) => Math.round(tile.getBoundingClientRect().height)))]).toEqual([width === 390 ? 160 : 141]);
  for (const tile of tiles) {
    const word = tile.querySelector<HTMLElement>('.course-word')!;
    const name = tile.querySelector<HTMLElement>('.course-name')!;
    expect(word.textContent).not.toBe('');
    if (tile.matches('.unsaid')) expect(name.scrollHeight, name.textContent!).toBeLessThanOrEqual(name.clientHeight);
    else expect(word.scrollWidth, word.textContent!).toBeLessThanOrEqual(word.clientWidth);
  }
  expect(new Set(tiles.filter((tile) => tile.matches('.unsaid')).map((tile) => tile.querySelector('[data-state]')!.getAttribute('data-state')))).toEqual(new Set(['notTaken']));
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
});

it('says beside "Not taken" that the prerequisites are met, where the course has some', async () => {
  await openEveryState(1280, 'en');
  const notes = all('.ex-note').filter((note) => note.offsetWidth > 0).map((note) => [note.closest('[data-test]')!.getAttribute('data-test'), note.textContent]);
  expect(notes.slice(0, notes.length / GROUPS.length).sort()).toEqual([['course-ZZ104', 'Needs ZZ102'], ['course-ZZ106', 'Prerequisites met']]);
});

it.each([1280, 390])('puts the figure of every group on one column and its name level with the glyph, at %i px', async (width) => {
  await openEveryState(width, 'en');
  const right = (selector: string) => all(selector).map((element) => Math.round(element.getBoundingClientRect().right));
  expect(new Set(right('.ex-figure > b')).size).toBe(1);
  const left = (selector: string) => all(selector).map((element) => Math.round(element.getBoundingClientRect().left));
  expect(new Set(left('.ex-name')).size).toBe(1);
  expect(left('.ex-head > .glyph')).toEqual(all('.ex-grid').map((grid) => Math.round(grid.firstElementChild!.getBoundingClientRect().left)));
});

it('moves nothing when a tile or a filter is hovered', async () => {
  await openEveryState(1280, 'en');
  const everything = () => boxesOf(all('.ex-tools, .ex-tools *:not(.ui-select-list *), .ex-head, .ex-head *:not(.row-bar *), .ex-group .course-tile, .course-tile *'));
  const before = everything();
  for (const target of [...all('.ex-tools .ui-select-trigger'), ...all('.ex-group .course-tile').slice(0, COURSES.length)]) {
    await userEvent.hover(target);
    expect(everything()).toEqual(before);
  }
});

it.each([1280, 390])('keeps the group filter in reach at the foot of the page, and brings the list back up when it narrows, at %i px', async (width) => {
  await openEveryState(width, 'en', MANY_GROUPS);
  window.scrollTo(0, 900);
  const filter = document.querySelector<HTMLElement>('[data-test="group-filter"]')!;
  await expect.poll(() => window.scrollY).toBe(900);
  expect(filter.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
  expect(filter.getBoundingClientRect().bottom).toBeLessThan(200);
  await page.getByRole('combobox', { name: 'Filter by group' }).click();
  await page.getByRole('option').nth(2).click();
  await expect.poll(() => all('.ex-group')).toHaveLength(1);
  await expect.poll(() => document.querySelector('.ex-head')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(Math.floor(document.querySelector('.ex-tools')!.getBoundingClientRect().bottom));
});
