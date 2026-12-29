import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuth } from '../auth/store.js';
import type { CourseDetail, Curriculum, CurriculumCourse, Program, RequirementGroup } from '../curriculum/api.js';
import { useLocale } from '../locale.js';
import { onboarding } from '../onboarding/testing/fixtures.js';
import { hung, mockApi, status } from '../testing/fetch.js';
import { askForReducedMotion } from '../testing/motion.js';
import { chooseOption, optionsOf } from '../testing/select.js';
import { setup } from '../testing/signed-in.js';
import { statusRegionOf, statusRegions } from '../testing/status-region.js';
import ExplorerView from './ExplorerView.vue';
import PrerequisiteGraph from './PrerequisiteGraph.vue';
import { EXPLORER_MESSAGES } from './messages.js';
import { warmRoutes } from '../testing/routes.js';

const course = (code: string, nameVi: string, credits = 4, nameEn: string | null = null): CurriculumCourse => ({
  code,
  nameVi,
  nameEn,
  credits,
  theoryPeriods: 45,
  labPeriods: 30,
  exercisePeriods: null,
  projectPeriods: 0,
  prerequisites: null,
  offeringTerms: null,
  registrationRule: null,
});
const group = (id: string, name: string, kind: RequirementGroup['kind'], courses: CurriculumCourse[], extra: Partial<RequirementGroup> = {}): RequirementGroup => ({
  id: `00000000-0000-4000-8000-00000000${id}`,
  name,
  nameEn: null,
  kind,
  creditsTotal: kind === 'compulsory' ? 8 : null,
  creditsTotalMin: kind === 'elective' ? 12 : null,
  officialNotes: null,
  officialNotesEn: null,
  options: [],
  courses,
  ...extra,
});
const ML = course('ZZ414', 'Học máy thử', 4, 'Machine learning (test)');
const CURRICULUM: Curriculum = {
  id: '00000000-0000-4000-8000-0000000000c1',
  code: 'APCS2024',
  program: { code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null, trainingType: 'advanced' },
  cohortYear: 2024,
  nameVi: 'CTĐT thử khóa 2024',
  nameEn: null,
  language: 'en',
  totalCreditsMin: 163,
  requirementGroups: [
    group('0a01', 'Tự chọn Computer Science (C)', 'elective', [ML]),
    group('0a02', 'Kiến thức Math', 'compulsory', [course('ZZ101', 'Giải tích thử'), course('ZZ102', 'Đại số thử', 3)], {
      officialNotes: 'Ghi chú thử của nhóm.',
    }),
    group('0a03', 'Kiến thức Computer Science (A): bắt buộc', 'compulsory', [{ ...course('ZZ201', 'Lập trình thử'), prerequisites: [] }]),
  ],
};
const PROGRAMS: Program[] = [{ code: 'APCS', nameVi: 'Chương trình Tiên tiến thử', nameEn: null, faculty: null, trainingType: 'advanced', cohortYears: [2024, 2025], offeredCohortYears: [2024, 2025] }];
const DETAIL: CourseDetail = {
  ...ML,
  memberships: [
    {
      programCode: 'APCS',
      cohortYear: 2024,
      curriculumCode: 'APCS2024',
      requirementGroupId: '00000000-0000-4000-8000-000000000a01',
      requirementGroupName: 'Tự chọn Computer Science (C)',
      requirementGroupNameEn: null,
      kind: 'elective',
    },
  ],
};

let wrapper: VueWrapper | undefined;

async function render(routes: Record<string, unknown> = {}, path = '/explorer', options?: Parameters<typeof setup>[1]) {
  const fetch = mockApi({
    'GET /programs': { programs: PROGRAMS },
    'GET /programs/APCS/curricula/2024': CURRICULUM,
    'GET /programs/APCS/curricula/2024/standing': {
      courses: [
        { code: 'ZZ101', transcriptStatus: 'failed', readiness: null, missingPrerequisites: [] },
        { code: 'ZZ102', transcriptStatus: null, readiness: null, missingPrerequisites: [] },
        { code: 'ZZ201', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
        { code: 'ZZ414', transcriptStatus: null, readiness: null, missingPrerequisites: [] },
      ],
    },
    'GET /programs/APCS/curricula/2025/standing': {
      courses: [
        { code: 'ZZ101', transcriptStatus: 'failed', readiness: null, missingPrerequisites: [] },
        { code: 'ZZ102', transcriptStatus: null, readiness: null, missingPrerequisites: [] },
        { code: 'ZZ201', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
        { code: 'ZZ414', transcriptStatus: null, readiness: null, missingPrerequisites: [] },
      ],
    },
    'GET /courses/ZZ414': DETAIL,
    ...routes,
  });
  const app = await setup(path, options);
  wrapper = mount(ExplorerView, { global: { plugins: [app.pinia, app.router] }, attachTo: document.body });
  await flushPromises();
  return { w: wrapper, fetch, router: app.router };
}

const headings = (w: VueWrapper) => w.findAll('[data-test="group"] h2').map((h) => h.text());
const drawerNote = (w: VueWrapper) => w.get('dialog[open] [data-test="no-prerequisites"]').text();
const drawerTerms = (w: VueWrapper) => w.get('dialog[open] [data-test="offering-terms"]').text();
const groupFilter = (w: VueWrapper) => w.get('[data-test="group-filter"]');
const statusFilter = (w: VueWrapper) => w.get('[data-test="status-filter"]');
const kindFilter = (w: VueWrapper) => w.get('[data-test="kind-filter"]');
const stateOf = (w: VueWrapper, code: string) => w.get(`[data-test="course-${code}"] [data-state]`).attributes('data-state');
const codes = (w: VueWrapper) => w.findAll('.course-tile .course-code').map((k) => k.text());

beforeAll(() => warmRoutes('plans'));

describe('ExplorerView (F4)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.restoreAllMocks();
  });

  it('opens a shared graph, toggles its dependency chain, and returns focus to the details button', async () => {
    const graphCurriculum = {
      ...CURRICULUM,
      requirementGroups: [
        group('0b01', 'Thesis', 'elective', [
          { ...course('CS469', 'Thesis preparation'), prerequisites: [] },
          { ...course('CS470', 'Thesis'), prerequisites: ['CS469'] },
          { ...course('ZZ301', 'Follow-up'), prerequisites: ['CS470', 'ZZ999'] },
          { ...course('ZZ302', 'Other chain'), prerequisites: ['CS469'] },
          course('ZZ303', 'Unrecorded'),
        ]),
        group('0b02', 'Additional group', 'elective', [
          { ...course('CS470', 'Thesis'), prerequisites: ['CS469', 'CS469'] },
        ]),
      ],
    };
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': graphCurriculum,
      'GET /courses/CS470': { ...DETAIL, code: 'CS470' },
    }, '/explorer#graph');
    useLocale().set('en');
    await flushPromises();
    expect(w.get('#graph').text()).toBe('Prerequisite graph');
    expect(w.get('#graph').attributes('aria-selected')).toBe('true');
    expect.soft(w.get('#explorer-graph-panel').attributes('tabindex')).toBeUndefined();
    expect(w.get('.graph-scroll').attributes('tabindex')).toBe('0');
    expect(w.findAll('[data-test="graph-edge"]').map((edge) => [edge.attributes('data-from'), edge.attributes('data-to')])).toEqual([
      ['CS469', 'CS470'], ['CS470', 'ZZ301'], ['ZZ999', 'ZZ301'], ['CS469', 'ZZ302'],
    ]);
    expect(w.get('[data-test="graph-node-ZZ999"]').text()).toContain('Outside this curriculum');
    expect(w.get('[data-test="graph-coverage"]').text()).toContain('Prerequisite data is missing for 1 of 5 courses');
    const node = w.get('[data-test="graph-node-CS470"]');
    await node.trigger('click');
    expect(node.attributes('aria-pressed')).toBe('true');
    expect(w.get('[data-test="graph-chain"]').text()).toContain('CS469');
    expect(w.get('[data-test="graph-chain"]').text()).toContain('ZZ301');
    expect(w.findAll('[data-test="graph-edge"].highlighted')).toHaveLength(2);
    expect(w.find('dialog[open]').exists()).toBe(false);

    await node.trigger('click');
    expect(node.attributes('aria-pressed')).toBe('false');
    expect(w.find('[data-test="graph-chain"]').exists()).toBe(false);
    expect(w.find('dialog[open]').exists()).toBe(false);

    await node.trigger('click');
    const details = w.get('[data-test="graph-chain"] button');
    await details.trigger('click');
    await flushPromises();
    expect(w.get('dialog[open] h2').text()).toBe('Thesis');
    await w.get('dialog[open] button[aria-label="Close"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(details.element);
  });

  it('draws only the one recorded link of an APCS curriculum, CS469 before CS470, with no coverage warning', async () => {
    const noPrerequisite = (code: string) => ({ ...course(code, `Course ${code}`), prerequisites: [] });
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': {
        ...CURRICULUM,
        requirementGroups: [
          group('0b01', 'Core', 'compulsory', ['ZZ101', 'ZZ102', 'ZZ201'].map(noPrerequisite)),
          group('0b02', 'Thesis', 'elective', [noPrerequisite('CS469'), { ...course('CS470', 'Thesis'), prerequisites: ['CS469'] }]),
        ],
      },
    }, '/explorer#graph');
    useLocale().set('en');
    await flushPromises();
    expect(w.findAll('[data-test="graph-edge"]').map((edge) => [edge.attributes('data-from'), edge.attributes('data-to')])).toEqual([['CS469', 'CS470']]);
    expect(w.findAll('[data-test^="graph-node-"]').map((node) => node.attributes('data-test'))).toEqual(['graph-node-CS469', 'graph-node-CS470']);
    expect(w.find('[data-test="graph-coverage"]').exists()).toBe(false);
    expect(w.find('[data-test="graph-empty"]').exists()).toBe(false);

    await w.get('[data-test="graph-node-CS469"]').trigger('click');
    const chain = w.get('[data-test="graph-chain"]').text();
    expect(chain).toContain(EXPLORER_MESSAGES.en.noPrerequisite);
    expect(chain).toContain(EXPLORER_MESSAGES.en.graphDownstream('CS470'));
  });

  it('switches tabs with the keyboard and explains the difference between an empty and an unknown graph', async () => {
    const { w, router } = await render({
      'GET /programs/APCS/curricula/2025': {
        ...CURRICULUM,
        requirementGroups: [group('0b01', 'Recorded', 'compulsory', [{ ...course('ZZ201', 'Course'), prerequisites: [] }])],
      },
    });
    useLocale().set('en');
    await flushPromises();
    const listTab = w.get('#explorer-list-tab');
    const graphTab = w.get('#graph');
    expect(listTab.attributes('aria-selected')).toBe('true');
    await listTab.trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(router.currentRoute.value.hash).toBe('#graph');
    expect(document.activeElement).toBe(graphTab.element);
    expect(w.get('[data-test="graph-empty"]').text()).toContain(EXPLORER_MESSAGES.en.graphNoRecords);
    expect(w.get('[data-test="graph-coverage"]').text()).toContain('missing for 3 of 4 courses');

    await chooseOption(w.findAll('.head-actions [role="combobox"]')[1]!, 'Cohort 2025');
    await flushPromises();
    expect(w.get('[data-test="graph-empty"]').text()).toContain(EXPLORER_MESSAGES.en.graphNoPrerequisites);
    expect(w.find('[data-test="graph-coverage"]').exists()).toBe(false);
    await graphTab.trigger('keydown', { key: 'Home' });
    await flushPromises();
    expect(router.currentRoute.value.hash).toBe('');
    expect(document.activeElement).toBe(listTab.element);
    expect(w.get('[data-test="course-ZZ201"]').isVisible()).toBe(true);
  });

  it.each(['ArrowRight', 'ArrowLeft', 'Home', 'End'])('ignores Alt+%s on the tablist', async (key) => {
    const { w, router } = await render();
    const listTab = w.get('#explorer-list-tab');
    const event = new KeyboardEvent('keydown', { key, altKey: true, cancelable: true, bubbles: true });
    listTab.element.dispatchEvent(event);
    await flushPromises();
    expect(event.defaultPrevented).toBe(false);
    expect(router.currentRoute.value.hash).toBe('');
    expect(listTab.attributes('aria-selected')).toBe('true');
  });

  it('keeps focus on the list tab when clicking it from a graph with a linked course', async () => {
    const { w, router } = await render({}, '/explorer?course=ZZ102#graph');
    const listTab = w.get<HTMLButtonElement>('#explorer-list-tab');
    w.get<HTMLButtonElement>('#graph').element.focus();
    await listTab.trigger('click');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ102');
    expect(document.activeElement).toBe(listTab.element);
  });

  it('returns focus to the List tab on Back without jumping to the linked course', async () => {
    const { w, router } = await render({}, '/explorer?course=ZZ102#graph');
    router.options.history.replace('/explorer?course=ZZ102');
    router.options.history.push('/explorer?course=ZZ102#graph');
    w.get<HTMLButtonElement>('#graph').element.focus();

    router.back();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ102');
    expect(document.activeElement).toBe(w.get('#explorer-list-tab').element);
  });

  it('keeps arrow-key tab changes out of browser history', async () => {
    const { w, router } = await render({}, '/explorer?course=ZZ101');
    await router.push('/explorer?course=ZZ102');
    await w.get('#explorer-list-tab').trigger('keydown', { key: 'ArrowRight' });
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ102#graph');
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ101');
  });

  it('keeps focus on the list tab when switching from #graph by keyboard while ?course= is in the URL', async () => {
    const { w, router } = await render({}, '/explorer?course=ZZ102#graph');
    const listTab = w.get('#explorer-list-tab');
    const graphTab = w.get('#graph');
    await graphTab.trigger('keydown', { key: 'ArrowLeft' });
    await flushPromises();
    expect(router.currentRoute.value.hash).toBe('');
    expect(document.activeElement).toBe(listTab.element);
  });

  it('keeps the graph chain live region atomic, excludes the details button from it, reports unrecorded prerequisites, and returns focus to the details button', async () => {
    const graphCurriculum = {
      ...CURRICULUM,
      requirementGroups: [
        group('0b01', 'Thesis', 'elective', [
          course('CS469', 'Thesis preparation'),
          { ...course('CS470', 'Thesis'), prerequisites: ['CS469'] },
        ]),
      ],
    };
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': graphCurriculum,
      'GET /courses/CS469': { ...DETAIL, code: 'CS469' },
    }, '/explorer#graph');
    useLocale().set('en');
    await flushPromises();

    const liveRegion = w.get('[aria-live="polite"]');
    expect(liveRegion.attributes('aria-atomic')).toBe('true');

    await w.get('[data-test="graph-node-CS469"]').trigger('click');
    const chain = w.get('[data-test="graph-chain"]');
    expect(liveRegion.text()).toContain(EXPLORER_MESSAGES.en.notRecorded);
    expect(liveRegion.find('button').exists()).toBe(false);

    const detailsButton = chain.get('button');
    await detailsButton.trigger('click');
    await flushPromises();
    expect(w.get('dialog[open] h2').text()).toBe('Thesis preparation');
    await w.get('dialog[open] button[aria-label="Close"]').trigger('click');
    await flushPromises();
    expect(document.activeElement).toBe(detailsButton.element);
  });

  it('clears a stale graph selection when the groups prop updates without unmounting', async () => {
    const app = await setup('/explorer#graph');
    const initialGroups = [
      group('0b01', 'Thesis', 'elective', [
        { ...course('CS469', 'Thesis preparation'), prerequisites: [] },
        { ...course('CS470', 'Thesis'), prerequisites: ['CS469'] },
      ]),
    ];
    const nextGroups = [
      group('0b02', 'Other', 'elective', [
        { ...course('ZZ101', 'Math 1'), prerequisites: [] },
        { ...course('ZZ102', 'Math 2'), prerequisites: ['ZZ101'] },
      ]),
    ];
    wrapper = mount(PrerequisiteGraph, {
      props: { groups: initialGroups },
      global: { plugins: [app.pinia, app.router] },
      attachTo: document.body,
    });
    await wrapper.get('[data-test="graph-node-CS470"]').trigger('click');
    expect(wrapper.find('[data-test="graph-chain"]').exists()).toBe(true);

    await wrapper.setProps({ groups: nextGroups });
    expect(wrapper.find('[data-test="graph-chain"]').exists()).toBe(false);

    await wrapper.setProps({ groups: initialGroups });
    expect(wrapper.get('[data-test="graph-node-CS470"]').attributes('aria-pressed')).toBe('false');
  });

  it('opens the curriculum of the student’s program and cohort, groups in colour order, without wrapping SelectMenu in label', async () => {
    const { w, fetch } = await render();
    expect(fetch.mock.calls.map(([url]) => String(url))).toContainEqual(expect.stringContaining('/programs/APCS/curricula/2024'));
    expect(w.get('[data-test="summary"]').text()).toBe(EXPLORER_MESSAGES.vi.summary(163));
    expect(headings(w)).toEqual(['Kiến thức Computer Science (A): bắt buộc', 'Kiến thức Math', 'Tự chọn Computer Science (C)']);
    for (const combo of w.findAll('.head-actions [role="combobox"]')) {
      expect(combo.element.closest('label')).toBeNull();
    }
    const [core, math, elective] = w.findAll('[data-test="group"]');
    expect(core!.get('.glyph').classes()).toContain('g-core');
    expect(core!.find('.glyph svg').exists()).toBe(false);
    expect(math!.text()).toContain('Bắt buộc · 8 tín chỉ');
    expect(math!.get('[data-test="group-figure"]').text()).toBe('0/2 đã đạt');
    expect(core!.get('.credit-rule').text()).toBe('8 tín chỉ');
    expect(elective!.get('.credit-rule').text()).toBe('tối thiểu 12 tín chỉ');
    expect(elective!.get('.glyph').classes()).toContain('g-elec');
    expect(elective!.get('[data-test="group-figure"]').text()).toBe('0 đã đạt');
    expect(w.get('[data-test="course-ZZ102"]').text()).toContain('3 tín chỉ');
  });

  it('brings the course named by ?course= into view, focused and glowing (the planner’s Taken tags link here)', async () => {
    const { w } = await render({}, '/explorer?course=ZZ102');
    const tile = w.get('[data-test="course-ZZ102"]');
    expect(document.activeElement).toBe(tile.element);
    expect(tile.classes()).toContain('flash');
  });

  it('focuses the linked course without a glow that would never end when the student asks for reduced motion', async () => {
    askForReducedMotion();
    try {
      const { w } = await render({}, '/explorer?course=ZZ102');
      const tile = w.get('[data-test="course-ZZ102"]');
      expect(document.activeElement).toBe(tile.element);
      expect(tile.classes()).not.toContain('flash');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('shows the linked course once: a later cohort switch keeps the student’s own search, and resets shownCourse so a linked course highlights in the switched cohort', async () => {
    const { w } = await render({ 'GET /programs/APCS/curricula/2025': { ...CURRICULUM, cohortYear: 2025 } }, '/explorer?course=ZZ102');
    await w.get('input[type="search"]').setValue('zz101');
    await chooseOption(w.findAll('.head-actions [role="combobox"]')[1]!, 'Khóa 2025');
    await flushPromises();
    expect((w.get('input[type="search"]').element as HTMLInputElement).value).toBe('zz101');

    await w.get('input[type="search"]').setValue('');
    await chooseOption(w.findAll('.head-actions [role="combobox"]')[1]!, 'Khóa 2024');
    await flushPromises();
    const tile = w.get('[data-test="course-ZZ102"]');
    expect(document.activeElement).toBe(tile.element);
    expect(tile.classes()).toContain('flash');
  });

  it('finds courses typed without diacritics, by name, English name or code', async () => {
    const { w } = await render();
    const search = w.get('input[type="search"]');
    await search.setValue('hoc may');
    expect(codes(w)).toEqual(['ZZ414']);
    await search.setValue('machine');
    expect(codes(w)).toEqual(['ZZ414']);
    await search.setValue('zz10');
    expect(codes(w)).toEqual(['ZZ101', 'ZZ102']);
    const regions = statusRegions(w);
    await search.setValue('khong co mon nay');
    const message = w.get('.card.empty');
    expect(message.text()).toContain(EXPLORER_MESSAGES.vi.noMatch);
    expect(regions).toContain(statusRegionOf(message));
  });

  it('says no course matches a search typed while the curriculum loads, in a status region that was there and empty before it arrived', async () => {
    let answer!: (response: Response) => void;
    const { w } = await render({ 'GET /programs/APCS/curricula/2024': () => new Promise<Response>((resolve) => (answer = resolve)) });
    await w.get('input[type="search"]').setValue('khong co mon nay');
    const regions = statusRegions(w);
    expect(regions.map((region) => region.textContent).join('')).toBe('');
    expect(regions.length).toBeGreaterThan(0);

    answer(Response.json(CURRICULUM));
    await flushPromises();
    const message = w.get('.card.empty');
    expect(message.text()).toContain(EXPLORER_MESSAGES.vi.noMatch);
    expect(regions).toContain(statusRegionOf(message));
  });

  it('says nothing about matches while no curriculum is chosen yet', async () => {
    const { w } = await render({ 'GET /programs': hung }, '/explorer', { onboarded: onboarding({ program: null, cohort: null }) });
    expect(w.find('.card.empty').exists()).toBe(false);
  });

  it('names each group filter as its group is named, shows only the group it picks, and goes back to all', async () => {
    const { w } = await render();
    expect(optionsOf(groupFilter(w))).toEqual(['Mọi nhóm', 'Kiến thức Computer Science (A): bắt buộc', 'Kiến thức Math', 'Tự chọn Computer Science (C)']);
    await chooseOption(groupFilter(w), 'Kiến thức Math');
    expect(headings(w)).toEqual(['Kiến thức Math']);
    await chooseOption(groupFilter(w), 'Mọi nhóm');
    expect(headings(w)).toHaveLength(3);
  });

  it('keeps every group open, with no control that folds it', async () => {
    const { w } = await render();
    expect(codes(w)).toEqual(['ZZ201', 'ZZ101', 'ZZ102', 'ZZ414']);
    expect(w.findAll('[data-test="group"] [aria-expanded]')).toHaveLength(0);
    expect(w.findAll('[data-test="group"] [inert]')).toHaveLength(0);
  });

  const MIXED_STANDING = {
    'GET /programs/APCS/curricula/2024/standing': {
      courses: [
        { code: 'ZZ101', transcriptStatus: 'failed', readiness: 'available', missingPrerequisites: [] },
        { code: 'ZZ102', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] },
        { code: 'ZZ201', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
        { code: 'ZZ414', transcriptStatus: 'in_progress', readiness: null, missingPrerequisites: [] },
      ],
    },
  };

  it.each([
    ['Chưa hoàn thành 3', ['ZZ201', 'ZZ101', 'ZZ414'], 'notPassed'],
    ['Đủ tiên quyết 2', ['ZZ201', 'ZZ101'], 'available'],
    ['Đang học 1', ['ZZ414'], 'inProgress'],
    ['Chưa đạt 1', ['ZZ101'], 'failed'],
    ['Đã đạt 1', ['ZZ102'], 'passed'],
  ])('narrows the courses to "%s" by the standing the API sent, and says how many match', async (option, expected, inAddress) => {
    const { w, router } = await render(MIXED_STANDING);
    await chooseOption(statusFilter(w), option);
    await flushPromises();
    expect(codes(w)).toEqual(expected);
    expect(w.get('[data-test="match-count"]').text()).toBe(EXPLORER_MESSAGES.vi.courses(expected.length));
    expect(router.currentRoute.value.query).toEqual({ status: inAddress });
  });

  it('counts the statuses within the other filters, and does not offer one that no course has', async () => {
    const { w } = await render(MIXED_STANDING);
    await chooseOption(kindFilter(w), 'Tự chọn');
    expect(codes(w)).toEqual(['ZZ414']);
    expect(optionsOf(statusFilter(w))).toEqual(['Mọi trạng thái', 'Chưa hoàn thành 1', 'Đủ tiên quyết 0', 'Đang học 1', 'Chưa đạt 0', 'Đã đạt 0']);
    await statusFilter(w).trigger('click');
    const disabled = w.findAll('.ex-tools [role="option"][aria-disabled="true"]').map((option) => option.text());
    expect(disabled).toEqual(['Đủ tiên quyết 0', 'Chưa đạt 0', 'Đã đạt 0']);
  });

  it('counts a course that is in two groups once', async () => {
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': { ...CURRICULUM, requirementGroups: [group('0a01', 'Tự chọn A', 'elective', [ML]), group('0a02', 'Tự chọn B', 'elective', [ML])] },
    });
    expect(codes(w)).toEqual(['ZZ414', 'ZZ414']);
    expect(w.get('[data-test="match-count"]').text()).toBe('1 môn');
  });

  it('keeps the filters in the address, so a reload or Back shows the same courses', async () => {
    const math = CURRICULUM.requirementGroups[1]!.id;
    const { w, router } = await render(MIXED_STANDING, `/explorer?q=thu&group=${math}&status=failed&kind=compulsory`);
    expect(codes(w)).toEqual(['ZZ101']);
    expect((w.get('input[type="search"]').element as HTMLInputElement).value).toBe('thu');
    await w.get('input[type="search"]').setValue('');
    await flushPromises();
    expect(router.currentRoute.value.query).toEqual({ group: math, status: 'failed', kind: 'compulsory' });

    await router.push('/explorer?course=ZZ414');
    await flushPromises();
    expect(codes(w)).toHaveLength(4);
    router.back();
    await flushPromises();
    expect(codes(w)).toEqual(['ZZ101']);
  });

  it('shows every course for a filter in the address that does not exist', async () => {
    const { w } = await render(MIXED_STANDING, '/explorer?group=zz&status=zz&kind=zz');
    expect(codes(w)).toHaveLength(4);
    expect(w.get('[data-test="clear-all"]').attributes('disabled')).toBeDefined();
  });

  it('clears every filter with one press in the bar, and moves focus to the search field', async () => {
    const { w, router } = await render(MIXED_STANDING);
    const clear = w.get('[data-test="clear-all"]');
    expect(clear.attributes('disabled')).toBeDefined();
    await chooseOption(kindFilter(w), 'Bắt buộc');
    await chooseOption(statusFilter(w), 'Đã đạt 1');
    expect(codes(w)).toEqual(['ZZ102']);
    await clear.trigger('click');
    await flushPromises();
    expect(codes(w)).toHaveLength(4);
    expect(router.currentRoute.value.query).toEqual({});
    expect(document.activeElement).toBe(w.get('input[type="search"]').element);
  });

  it('renders failed, in_progress, passed, and available badges returned by the backend rule engine without client-side rule math', async () => {
    const { w } = await render({
      'GET /programs/APCS/curricula/2024/standing': {
        courses: [
          { code: 'ZZ101', transcriptStatus: 'failed', readiness: null, missingPrerequisites: [] },
          { code: 'ZZ102', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] },
          { code: 'ZZ201', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
          { code: 'ZZ414', transcriptStatus: 'in_progress', readiness: null, missingPrerequisites: [] },
        ],
      },
    });
    expect(w.get('[data-test="course-ZZ101"] [data-state]').attributes('data-state')).toBe('failed');
    expect(w.get('[data-test="course-ZZ101"]').text()).toContain('Chưa đạt');
    expect(w.find('[data-test="course-ZZ101"] [data-test="course-readiness"]').exists()).toBe(false);

    expect(w.get('[data-test="course-ZZ102"] [data-state]').attributes('data-state')).toBe('passed');
    expect(w.get('[data-test="course-ZZ102"]').text()).toContain('Đã đạt');

    expect(w.get('[data-test="course-ZZ414"] [data-state]').attributes('data-state')).toBe('inProgress');
    expect(w.get('[data-test="course-ZZ414"]').text()).toContain('Đang học');

    expect(w.get('[data-test="course-ZZ201"] [data-test="course-readiness"]').attributes('data-readiness')).toBe('available');
    expect(w.get('[data-test="course-ZZ201"]').text()).toContain('Đủ tiên quyết');

    useLocale().set('en');
    await flushPromises();
    expect(w.get('[data-test="course-ZZ101"]').text()).toContain('Failed');
    expect(w.get('[data-test="course-ZZ102"]').text()).toContain('Passed');
    expect(w.get('[data-test="course-ZZ414"]').text()).toContain('In progress');
    expect(w.get('[data-test="course-ZZ201"]').text()).toContain('Prerequisites met');
  });

  it('lists a group in the order of UC-04 step 3: in progress, available, locked, passed; a failed course by its readiness, curriculum order kept within a state (#375)', async () => {
    const codes = ['ZZ301', 'ZZ302', 'ZZ303', 'ZZ304', 'ZZ305', 'ZZ306', 'ZZ307'];
    const ordered: Curriculum = { ...CURRICULUM, requirementGroups: [group('0a10', 'Nhóm thứ tự thử', 'compulsory', codes.map((code) => ({ ...course(code, `Môn ${code}`), prerequisites: [] })))] };
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': ordered,
      'GET /programs/APCS/curricula/2024/standing': {
        courses: [
          { code: 'ZZ301', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] },
          { code: 'ZZ302', transcriptStatus: 'in_progress', readiness: 'locked', missingPrerequisites: ['ZZ999'] },
          { code: 'ZZ303', transcriptStatus: 'failed', readiness: 'available', missingPrerequisites: [] },
          { code: 'ZZ304', transcriptStatus: null, readiness: 'locked', missingPrerequisites: ['ZZ999'] },
          { code: 'ZZ305', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
          { code: 'ZZ306', transcriptStatus: null, readiness: null, missingPrerequisites: [] },
          { code: 'ZZ307', transcriptStatus: 'failed', readiness: 'locked', missingPrerequisites: ['ZZ999'] },
        ],
      },
    });
    expect(w.findAll('.ex-grid button.course-tile').map((tile) => tile.attributes('data-test'))).toEqual(
      ['ZZ302', 'ZZ303', 'ZZ305', 'ZZ304', 'ZZ307', 'ZZ306', 'ZZ301'].map((code) => `course-${code}`),
    );
  });

  it('displays backend-computed locked vs available readiness and Unlocks downstream courses for CS469 -> CS470, with a link to the planner', async () => {
    const cs469: CurriculumCourse = { ...course('CS469', 'Đề cương khóa luận thử', 2, 'Thesis proposal (test)'), prerequisites: [] };
    const cs470: CurriculumCourse = { ...course('CS470', 'Khóa luận tốt nghiệp thử', 10, 'Graduation thesis (test)'), prerequisites: ['CS469'] };
    const thesisCurriculum: Curriculum = {
      ...CURRICULUM,
      requirementGroups: [group('0a09', 'Tốt nghiệp', 'compulsory', [cs469, cs470])],
    };

    const lockedRun = await render({
      'GET /programs/APCS/curricula/2024': thesisCurriculum,
      'GET /programs/APCS/curricula/2024/standing': {
        courses: [
          { code: 'CS469', transcriptStatus: 'failed', readiness: 'available', missingPrerequisites: [] },
          { code: 'CS470', transcriptStatus: null, readiness: 'locked', missingPrerequisites: ['CS469'] },
        ],
      },
      'GET /courses/CS469': { ...DETAIL, ...cs469 },
      'GET /courses/CS470': { ...DETAIL, ...cs470 },
    });
    expect(stateOf(lockedRun.w, 'CS469')).toBe('failed');
    expect(lockedRun.w.get('[data-test="course-CS470"] [data-test="course-readiness"]').attributes('data-readiness')).toBe('locked');
    expect(stateOf(lockedRun.w, 'CS470')).toBe('locked');
    expect(lockedRun.w.get('[data-test="course-CS470"]').text()).toContain('Cần CS469');
    expect(lockedRun.w.get('[data-test="course-CS470"]').text()).toContain('Chưa đủ tiên quyết');

    await lockedRun.w.get('[data-test="course-CS469"]').trigger('click');
    await flushPromises();
    const drawer469 = lockedRun.w.get('dialog[open]');
    expect(drawer469.get('[data-test="transcript-note"]').text()).toContain('Chưa đạt');
    expect(drawer469.get('[data-test="unlocks"]').text()).toContain('CS470 Khóa luận tốt nghiệp thử');
    expect(drawer469.get('[data-test="open-planner"]').attributes('href')).toBe('/plans');
    await drawer469.get('button[aria-label="Đóng"]').trigger('click');
    await flushPromises();

    await lockedRun.w.get('[data-test="course-CS470"]').trigger('click');
    await flushPromises();
    expect(lockedRun.w.get('dialog[open] [data-test="readiness-note"]').text()).toContain('Cần đạt trước: CS469 Đề cương khóa luận thử');
    expect(lockedRun.w.find('dialog[open] [data-test="unlocks"]').exists()).toBe(false);
    await lockedRun.w.get('dialog[open] [data-test="open-planner"]').trigger('click');
    await flushPromises();
    expect(lockedRun.router.currentRoute.value.name).toBe('plans');
    lockedRun.w.unmount();

    const unlockedRun = await render({
      'GET /programs/APCS/curricula/2024': thesisCurriculum,
      'GET /programs/APCS/curricula/2024/standing': {
        courses: [
          { code: 'CS469', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] },
          { code: 'CS470', transcriptStatus: null, readiness: 'available', missingPrerequisites: [] },
        ],
      },
    });
    expect(stateOf(unlockedRun.w, 'CS469')).toBe('passed');
    expect(stateOf(unlockedRun.w, 'CS470')).toBe('notTaken');
    expect(unlockedRun.w.get('[data-test="course-CS470"] .ex-note').text()).toBe('Đủ tiên quyết');
    expect(unlockedRun.w.get('[data-test="course-CS470"] [data-test="course-readiness"]').attributes('data-readiness')).toBe('available');
    expect(unlockedRun.w.get('[data-test="course-CS470"]').text()).toContain('Đủ tiên quyết');
  });

  it('shows no marks, and no error, when the curriculum standing cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'GET /programs/APCS/curricula/2024/standing': status(500) });
    expect(w.findAll('[data-state]')).toHaveLength(0);
    expect(w.findAll('[data-test="group-figure"]')).toHaveLength(0);
    expect(statusFilter(w).attributes('disabled')).toBeDefined();
    expect(w.findAll('[data-test="course-readiness"]')).toHaveLength(0);
    expect(w.find('[role="alert"]').exists()).toBe(false);
  });

  it('shows each group by its English name and notes in English, and by its Vietnamese ones in Vietnamese (#747)', async () => {
    const english = {
      ...CURRICULUM,
      requirementGroups: CURRICULUM.requirementGroups.map((g) => (g.officialNotes ? { ...g, name: 'Toán học', nameEn: 'Mathematics', officialNotesEn: 'Test notes of the group.' } : g)),
    };
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': english,
      'GET /courses/ZZ101': { ...DETAIL, code: 'ZZ101', memberships: [{ ...DETAIL.memberships[0]!, requirementGroupId: english.requirementGroups[1]!.id }] },
    });
    await w.get('[data-test="course-ZZ101"]').trigger('click');
    await flushPromises();
    const math = () => [w.findAll('[data-test="group"] h2')[1]!.text(), w.get('dialog[open] [data-test="official-rule"]').text()];
    expect(math()).toEqual(['Toán học', 'Ghi chú thử của nhóm.']);
    useLocale().set('en');
    await flushPromises();
    expect(math()).toEqual(['Mathematics', 'Test notes of the group.']);
    expect(w.findAll('[data-test="group"] h2').map((h) => h.text())).toContain('Tự chọn Computer Science (C)');
  });

  it('says a course recorded as having no prerequisite has none, in both languages, and still that its offering terms are not recorded', async () => {
    const { w } = await render({ 'GET /courses/ZZ201': { ...DETAIL, code: 'ZZ201' } });
    await w.get('[data-test="course-ZZ201"]').trigger('click');
    await flushPromises();
    expect([drawerNote(w), drawerTerms(w)]).toEqual(['Không có', 'Chưa có dữ liệu']);
    useLocale().set('en');
    await flushPromises();
    expect([drawerNote(w), drawerTerms(w)]).toEqual(['No prerequisite', 'Not recorded yet']);
  });

  it.each([
    [null, 'Chưa có dữ liệu', 'Not recorded yet'],
    [[], 'Không có', 'No prerequisite'],
    [['ZZ201'], 'ZZ201 Lập trình thử', 'ZZ201 Lập trình thử'],
  ])('lists the recorded offering terms of a course whose prerequisites are %j, in both languages', async (prerequisites, vi, en) => {
    const withTerms: Curriculum = {
      ...CURRICULUM,
      requirementGroups: CURRICULUM.requirementGroups.map((g) =>
        g.name === 'Kiến thức Computer Science (A): bắt buộc' ? { ...g, courses: [...g.courses, { ...course('ZZ203', 'Môn có kỳ mở thử'), prerequisites, offeringTerms: [1, 3] }] } : g,
      ),
    };
    const { w } = await render({ 'GET /programs/APCS/curricula/2024': withTerms, 'GET /courses/ZZ203': { ...DETAIL, code: 'ZZ203' } });
    await w.get('[data-test="course-ZZ203"]').trigger('click');
    await flushPromises();
    expect([drawerNote(w), drawerTerms(w)]).toEqual([vi, 'Học kỳ 1, Học kỳ 3']);
    useLocale().set('en');
    await flushPromises();
    expect([drawerNote(w), drawerTerms(w)]).toEqual([en, 'Term 1, Term 3']);
    expect(w.findAll('dialog[open] [data-offered]').map((chip) => [chip.text(), chip.attributes('data-offered')])).toEqual([['Term 1', 'true'], ['Term 2', 'false'], ['Term 3', 'true']]);
  });

  it('lists the recorded prerequisites of a course, as the seed records CS469 for CS470, in both languages', async () => {
    const withPrerequisite: Curriculum = {
      ...CURRICULUM,
      requirementGroups: CURRICULUM.requirementGroups.map((g) =>
        g.name === 'Kiến thức Computer Science (A): bắt buộc' ? { ...g, courses: [...g.courses, { ...course('ZZ202', 'Đồ án thử'), prerequisites: ['ZZ201'] }] } : g,
      ),
    };
    const { w } = await render({ 'GET /programs/APCS/curricula/2024': withPrerequisite, 'GET /courses/ZZ202': { ...DETAIL, code: 'ZZ202' } });
    await w.get('[data-test="course-ZZ202"]').trigger('click');
    await flushPromises();
    expect([drawerNote(w), drawerTerms(w)]).toEqual(['ZZ201 Lập trình thử', 'Chưa có dữ liệu']);
    useLocale().set('en');
    await flushPromises();
    expect([drawerNote(w), drawerTerms(w)]).toEqual(['ZZ201 Lập trình thử', 'Not recorded yet']);
  });

  it('shows and logs no failed load when opening a course finds the session ended', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render(
      { 'GET /programs/APCS/curricula/2025': { ...CURRICULUM, cohortYear: 2025 }, 'GET /courses/ZZ414': status(401) },
      '/explorer',
      { onboarded: onboarding({ cohort: 2025 }) },
    );
    await w.get('[data-test="course-ZZ414"]').trigger('click');
    await flushPromises();
    expect(useAuth().signedIn).toBe(false);
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('opens a course in a drawer, with its groups and a plain note that prerequisites are not recorded', async () => {
    const { w } = await render();
    await w.get('[data-test="course-ZZ414"]').trigger('click');
    await flushPromises();
    const drawer = w.get('dialog[open]');
    expect(drawer.get('h2').text()).toBe('Học máy thử');
    expect(drawer.text()).toContain('Machine learning (test)');
    expect(drawer.text()).toContain('Lý thuyết 45 · Thực hành 30');
    expect(drawer.get('[data-test="memberships"]').text()).toContain('Tự chọn Computer Science (C)');
    expect([drawerNote(w), drawerTerms(w)]).toEqual(['Chưa có dữ liệu', 'Chưa có dữ liệu']);
    expect(drawer.find('[data-test="transcript-note"]').exists()).toBe(false);
    await drawer.get('button[aria-label="Đóng"]').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
  });

  it.each([
    ['the Close button', (drawer: ReturnType<VueWrapper['get']>) => drawer.get('button[aria-label="Đóng"]').trigger('click')],
    ['Esc', (drawer: ReturnType<VueWrapper['get']>) => drawer.element.dispatchEvent(new Event('cancel', { cancelable: true }))],
  ])('gives focus back to the course tile when the drawer closes with %s, even where a click does not focus the tile (#401)', async (_, close) => {
    const { w } = await render();
    const tile = w.get('[data-test="course-ZZ414"]');
    (document.activeElement as HTMLElement | null)?.blur();
    await tile.trigger('click');
    await flushPromises();

    await close(w.get('dialog[open]'));
    await flushPromises();

    expect(document.activeElement).toBe(tile.element);
  });

  it('closes the drawer on a press outside it, and gives focus back to the tile', async () => {
    const { w } = await render();
    const tile = w.get('[data-test="course-ZZ414"]');
    await tile.trigger('click');
    await flushPromises();
    const drawer = w.get('dialog[open]');
    drawer.element.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 900, clientY: 900 }));
    drawer.element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: 900, clientY: 900 }));
    await flushPromises();
    expect(w.find('dialog[open]').exists()).toBe(false);
    expect(document.activeElement).toBe(tile.element);
  });

  it('lists only the groups of the shown curriculum in the drawer', async () => {
    const elsewhere = { ...DETAIL.memberships[0]!, curriculumCode: 'APCS2025', requirementGroupId: 'zz-other', requirementGroupName: 'Nhóm khóa khác' };
    const { w } = await render({ 'GET /courses/ZZ414': { ...DETAIL, memberships: [...DETAIL.memberships, elsewhere] } });
    await w.get('[data-test="course-ZZ414"]').trigger('click');
    await flushPromises();
    expect(w.findAll('[data-test="memberships"] li').map((item) => item.text())).toEqual(['Tự chọn Computer Science (C)']);
  });

  it('goes from a course to its prerequisite inside the drawer', async () => {
    const linked: Curriculum = {
      ...CURRICULUM,
      requirementGroups: [group('0a09', 'Tốt nghiệp', 'compulsory', [course('CS469', 'Đề cương thử'), { ...course('CS470', 'Khóa luận thử'), prerequisites: ['CS469'] }])],
    };
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': linked,
      'GET /courses/CS469': { ...DETAIL, code: 'CS469' },
      'GET /courses/CS470': { ...DETAIL, code: 'CS470' },
    });
    await w.get('[data-test="course-CS470"]').trigger('click');
    await flushPromises();
    await w.get('dialog[open] [data-test="open-CS469"]').trigger('click');
    await flushPromises();
    expect(w.get('dialog[open] h2').text()).toBe('Đề cương thử');
    expect(w.get('dialog[open]').element.contains(document.activeElement)).toBe(true);
  });

  it('draws how many courses of a compulsory group are passed, and no bar for an elective one', async () => {
    const { w } = await render({
      'GET /programs/APCS/curricula/2024/standing': { courses: [{ code: 'ZZ101', transcriptStatus: 'passed', readiness: null, missingPrerequisites: [] }] },
    });
    const [, math, elective] = w.findAll('[data-test="group"]');
    expect(math!.get('[role="progressbar"]').attributes()).toMatchObject({ 'aria-valuenow': '1', 'aria-valuemax': '2', 'aria-valuetext': EXPLORER_MESSAGES.vi.passedOf(1, 2) });
    expect(math!.get('[data-test="group-figure"]').text()).toBe('1/2 đã đạt');
    expect(elective!.find('[role="progressbar"]').exists()).toBe(false);
  });

  it('gives the school’s text of a group in the drawer of its courses, and hides a text that only repeats the course count', async () => {
    const { w } = await render({
      'GET /programs/APCS/curricula/2024': {
        ...CURRICULUM,
        requirementGroups: CURRICULUM.requirementGroups.map((g) => (g.officialNotes ? g : { ...g, officialNotes: '1 học phần' })),
      },
      'GET /courses/ZZ102': { ...DETAIL, code: 'ZZ102', memberships: [{ ...DETAIL.memberships[0]!, requirementGroupId: CURRICULUM.requirementGroups[1]!.id }] },
    });
    const rules = () => w.findAll('[data-test="official-rule"]').map((rule) => rule.text());
    expect(rules()).toEqual([]);
    await w.get('[data-test="course-ZZ102"]').trigger('click');
    await flushPromises();
    expect(rules()).toEqual(['Ghi chú thử của nhóm.']);
    const disclosure = w.get('dialog[open] [data-test="memberships"] details');
    expect(disclosure.attributes('open')).toBeUndefined();
    expect(disclosure.get('summary').text()).toBe('Tự chọn Computer Science (C)');
    await w.get('dialog[open] button[aria-label="Đóng"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="course-ZZ414"]').trigger('click');
    await flushPromises();
    expect(w.get('dialog[open] [data-test="memberships"]').text()).toBe('Tự chọn Computer Science (C)');
    expect(rules()).toEqual([]);
  });

  it('clears the search and the group filter from the no-match message, and puts focus in the search field', async () => {
    const { w } = await render();
    await chooseOption(groupFilter(w), 'Kiến thức Math');
    await w.get('input[type="search"]').setValue('khong co mon nay');
    await w.get('[data-test="clear-filters"]').trigger('click');
    await flushPromises();
    expect(headings(w)).toHaveLength(3);
    expect(document.activeElement).toBe(w.get('input[type="search"]').element);
  });

  it('shows the registration rule the API sends for a course, in both languages, and none for a course without one', async () => {
    const registrationRule = { earliest: { yearOfStudy: 4, number: 2 as const }, creditMinimum: { credits: 140, from: { year: 2026, number: 1 as const } }, isInternship: false, directlyAfter: 'ZZ469' };
    const ruled: Curriculum = {
      ...CURRICULUM,
      requirementGroups: [group('0a09', 'Tốt nghiệp', 'compulsory', [{ ...course('ZZ470', 'Khóa luận thử'), registrationRule }, course('ZZ102', 'Môn thường thử')])],
    };
    const { w } = await render({ 'GET /programs/APCS/curricula/2024': ruled, 'GET /courses/ZZ470': { ...DETAIL, code: 'ZZ470' }, 'GET /courses/ZZ102': { ...DETAIL, code: 'ZZ102' } });
    const lines = () => w.findAll('dialog[open] [data-test="registration-note"] li').map((li) => li.text());
    await w.get('[data-test="course-ZZ470"]').trigger('click');
    await flushPromises();
    expect(lines()).toEqual(['Học sớm nhất vào HK2 2027–2028.', 'Đăng ký từ HK1 2026–2027: cần ít nhất 140 tín chỉ tính vào tổng tín chỉ tốt nghiệp.', 'Học ngay sau học kỳ học ZZ469.']);
    const heading = () => w.get('dialog[open] [data-test="registration-note"]').element.previousElementSibling?.textContent;
    expect(heading()).toBe('Điều kiện khác');
    useLocale().set('en');
    await flushPromises();
    expect(heading()).toBe('Other conditions');
    expect(lines()).toEqual(['Take it no earlier than Term 2 2027–2028.', 'To register from Term 1 2026–2027: at least 140 credits that count toward graduation.', 'Take it in the term right after ZZ469.']);
    await w.get('dialog[open] button[aria-label="Close"]').trigger('click');
    await flushPromises();
    await w.get('[data-test="course-ZZ102"]').trigger('click');
    await flushPromises();
    expect(w.find('dialog[open] [data-test="registration-note"]').exists()).toBe(false);
  });

  it('switches to another cohort of the program', async () => {
    const { w, fetch } = await render({ 'GET /programs/APCS/curricula/2025': { ...CURRICULUM, cohortYear: 2025, totalCreditsMin: 150 } });
    await chooseOption(w.findAll('.head-actions [role="combobox"]')[1]!, 'Khóa 2025');
    await flushPromises();
    expect(fetch.mock.calls.map(([url]) => String(url))).toContainEqual(expect.stringContaining('/programs/APCS/curricula/2025'));
    expect(w.get('[data-test="summary"]').text()).toContain('150 tín chỉ');
  });

  it('says so when the cohort has no curriculum (404)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { w } = await render({ 'GET /programs/APCS/curricula/2024': status(404) });
    expect(w.get('[role="alert"]').text()).toContain(EXPLORER_MESSAGES.vi.noCurriculum);
  });

  it('shows the failure with Retry, not two blank pickers, when the programs cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failing = true;
    const { w } = await render({ 'GET /programs': () => (failing ? status(429)() : Response.json({ programs: PROGRAMS })) });
    expect(w.get('[role="alert"]').text()).toContain(EXPLORER_MESSAGES.vi.programsFailed);
    expect(w.findAll('.head-actions [role="combobox"]')).toHaveLength(0);
    expect(codes(w)).toContain('ZZ414');

    failing = false;
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(w.find('[role="alert"]').exists()).toBe(false);
    expect(w.findAll('.head-actions [role="combobox"]')).toHaveLength(2);
    expect(document.activeElement).toBe(w.get('h1').element);
  });

  const COHORT_2025 = { 'GET /programs/APCS/curricula/2025': { ...CURRICULUM, cohortYear: 2025, nameVi: 'CTĐT thử khóa 2025', totalCreditsMin: 177 } };
  const cohortSelect = (w: VueWrapper) => w.findAll('.head-actions [role="combobox"]')[1]!;
  const curriculaAsked = (fetch: Awaited<ReturnType<typeof render>>['fetch']) =>
    fetch.mock.calls.map(([url]) => String(url)).filter((url) => /curricula\/\d+$/.test(url)).map((url) => url.slice(-4));

  it('shows no other cohort’s courses for a cohort in the address while the programs cannot be loaded, and opens it on Retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let failing = true;
    const { w, fetch } = await render({ ...COHORT_2025, 'GET /programs': () => (failing ? status(429)() : Response.json({ programs: PROGRAMS })) }, '/explorer?cohort=2025');
    expect(w.get('[role="alert"]').text()).toContain(EXPLORER_MESSAGES.vi.programsFailed);
    expect(codes(w)).toEqual([]);
    expect(w.get('[data-test="summary"]').text()).toBe('');
    expect(curriculaAsked(fetch)).toEqual([]);

    failing = false;
    await w.get('[role="alert"] button').trigger('click');
    await flushPromises();
    expect(curriculaAsked(fetch)).toEqual(['2025']);
  });

  it('does not say the graph has no links while the programs that name the cohort in the address are loading', async () => {
    let answer: (response: Response) => void = () => {};
    const { w } = await render({ ...COHORT_2025, 'GET /programs': () => new Promise<Response>((resolve) => (answer = resolve)) }, '/explorer?cohort=2025#graph');
    expect(w.find('#explorer-graph-panel [data-test="skeleton"]').exists()).toBe(true);
    expect(w.text()).not.toContain(EXPLORER_MESSAGES.vi.graphNoRecords);
    expect(w.findComponent(PrerequisiteGraph).exists()).toBe(false);

    answer(Response.json({ programs: PROGRAMS }));
    await flushPromises();
    expect(w.findComponent(PrerequisiteGraph).exists()).toBe(true);
  });

  it('keeps another cohort in the address, without a history entry or a scroll, and drops it for the student’s own', async () => {
    const { w, router } = await render(COHORT_2025, '/explorer?course=ZZ102');
    router.options.history.replace('/explorer?course=ZZ101');
    router.options.history.push('/explorer?course=ZZ102');
    const before = router.currentRoute.value;

    await chooseOption(cohortSelect(w), 'Khóa 2025');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ102&cohort=2025');
    expect(router.options.scrollBehavior!(router.currentRoute.value, before, null)).toBe(false);

    await chooseOption(cohortSelect(w), 'Khóa 2024');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ102');
    router.back();
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?course=ZZ101');
  });

  it('keeps the graph tab open when another cohort is chosen there', async () => {
    const { w, router } = await render(COHORT_2025, '/explorer#graph');
    await chooseOption(cohortSelect(w), 'Khóa 2025');
    await flushPromises();
    expect(router.currentRoute.value.fullPath).toBe('/explorer?cohort=2025#graph');
  });

  it('opens the cohort named in the address, as after a reload, and follows Back and Forward', async () => {
    const { w, router, fetch } = await render(COHORT_2025, '/explorer?cohort=2025');
    expect(curriculaAsked(fetch)).toEqual(['2025']);
    expect(w.get('[data-test="summary"]').text()).toContain('177');
    expect(cohortSelect(w).text()).toBe('Khóa 2025');

    await router.push('/explorer');
    await flushPromises();
    expect(w.get('[data-test="summary"]').text()).toContain(String(CURRICULUM.totalCreditsMin));
    expect(cohortSelect(w).text()).toBe('Khóa 2024');
    router.back();
    await flushPromises();
    expect(w.get('[data-test="summary"]').text()).toContain('177');
    expect(cohortSelect(w).text()).toBe('Khóa 2025');
    router.forward();
    await flushPromises();
    expect(w.get('[data-test="summary"]').text()).toContain(String(CURRICULUM.totalCreditsMin));
    expect(cohortSelect(w).text()).toBe('Khóa 2024');
  });

  it.each(['cohort=1999', 'cohort=abc', 'program=ZZ&cohort=2025', 'program=ZZ', 'cohort=2025&cohort=2025'])(
    'opens the student’s own cohort, without an error, for an unknown %s',
    async (query) => {
      const { w, fetch } = await render(COHORT_2025, `/explorer?${query}`);
      expect(curriculaAsked(fetch)).toEqual(['2024']);
      expect(w.find('[role="alert"]').exists()).toBe(false);
    },
  );
});
