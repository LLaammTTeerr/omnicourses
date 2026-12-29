import { flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, ref, shallowRef } from 'vue';
import type { TermSummary } from '../audit/api.js';
import { course as auditCourse, degreeAudit, group as auditGroup } from '../audit/testing/fixtures.js';
import type { Curriculum } from '../curriculum/api.js';
import { groupColour } from '../curriculum/present.js';
import { termKey, termName, type Term } from '../terms.js';
import { mockApi, restoreMocksAfterCheckingCalls, status } from '../testing/fetch.js';
import { signedInPinia } from '../testing/signed-in.js';
import type { Plan, PlanIssue, PlanIssues, PlanTermLoad } from './api.js';
import { attachIssues, type AttachedIssues, type Board, type DropVerdict, type Moving, type Row, type Tile } from './board.js';
import { PLANNER_MESSAGES } from './messages.js';
import { commonestCredits, courseMap, usePlanCourses, usePlanView } from './present.js';
import type { RowPreview } from './session.js';
import { CURRICULUM, curriculumCourse, ELECTIVE_GROUP, group, issue, plan, report } from './testing/fixtures.js';

describe('commonestCredits', () => {
  it('offers the credits most courses of the group carry', () => {
    const g = group(ELECTIVE_GROUP, 'Tự chọn', 'elective', [curriculumCourse('ZZ401', 'A', 4), curriculumCourse('ZZ402', 'B', 3), curriculumCourse('ZZ403', 'C', 3)]);
    expect(commonestCredits(g)).toBe(3);
  });

  it('takes the larger credits on a tie', () => {
    const g = group(ELECTIVE_GROUP, 'Tự chọn', 'elective', [curriculumCourse('ZZ401', 'A', 2), curriculumCourse('ZZ402', 'B', 4)]);
    expect(commonestCredits(g)).toBe(4);
  });
});

describe('courseMap', () => {
  it('uses the preferred occurrence of a course when it is listed under two groups', () => {
    const core = CURRICULUM.requirementGroups[0]!;
    const elective = group(ELECTIVE_GROUP, 'Tự chọn Computer Science (C)', 'elective', [{ ...core.courses[0]!, credits: 8 }]);
    const catalog = courseMap([elective, core]);
    expect(catalog.get('ZZ101')).toMatchObject({ course: core.courses[0], colour: 'core' });
    expect(catalog.get('ZZ102')?.course).toBe(core.courses[1]);
  });
});

const T1 = { year: 2026, number: 1 } as const;
const T2 = { year: 2026, number: 2 } as const;
const T3 = { year: 2026, number: 3 } as const;
const VIETNAM_10_AM_1_OCTOBER_2026 = new Date('2026-10-01T03:00:00Z');
const UNKNOWN_GROUP = 'zz-gone';
const MISSING_CODE = 'ZZ999';
const SLOT_CREDITS = 3;
const ELECTIVE = CURRICULUM.requirementGroups[1]!;
const ELECTIVE_COLOUR = groupColour(ELECTIVE);
const m = PLANNER_MESSAGES.vi;

const courseTile = (key: number, code: string | null): Tile => ({ key, placement: { kind: 'course', courseCode: code, requirementGroupId: null, credits: null } });
const slotTile = (key: number, groupId: string): Tile => ({ key, placement: { kind: 'slot', courseCode: null, requirementGroupId: groupId, credits: SLOT_CREDITS } });

interface ViewOptions {
  report?: PlanIssues;
  grades?: [string, number][];
  inProgress?: string[];
  passed?: string[];
}

function planView(board: Row[], { report: checked, grades = [], inProgress = [], passed = [] }: ViewOptions = {}) {
  const groups = CURRICULUM.requirementGroups;
  const sources = {
    board: ref<Board>(board),
    issues: shallowRef<AttachedIssues | null>(checked ? attachIssues(board, checked) : null),
    courses: {
      catalog: computed(() => courseMap(groups)),
      groupNames: computed(() => new Map(groups.map((g) => [g.id, g]))),
      gradeOf: computed(() => new Map(grades)),
      passedCodes: computed(() => new Set(passed)),
      inProgressNow: computed(() => inProgress.map((code) => ({ code, name: null, credits: null, colour: 'core' as const }))),
    },
    moving: shallowRef<Moving | null>(null),
    previews: shallowRef(new Map<string, RowPreview>()),
    lifted: shallowRef<{ key: number; target: number } | null>(null),
    dropRow: shallowRef<string | null>(null),
  };
  const view = usePlanView(sources);
  const rowAt = (term: Term) => view.rows.value.find((r) => r.key === termKey(term))!;
  return { ...sources, ...view, rowAt };
}

const done = (verdict: DropVerdict | null): RowPreview => ({ status: 'done', attached: null, verdict });

describe('usePlanView', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  describe('tiles', () => {
    it('titles a course by its code, a slot by its group, and a slot of an unknown group as such', () => {
      const v = planView([{ term: T1, tiles: [courseTile(1, 'ZZ101'), slotTile(2, ELECTIVE_GROUP), slotTile(3, UNKNOWN_GROUP), courseTile(4, null)] }]);
      expect(v.rowAt(T1).tiles.map((t) => t.title)).toEqual(['ZZ101', m.slot(ELECTIVE.name), m.slot(m.slotGroupUnknown), '?']);
    });

    it('shows a slot with its reserved credits and its group colour, apart from a course', () => {
      const [course, slot] = planView([{ term: T1, tiles: [courseTile(1, 'ZZ101'), slotTile(2, ELECTIVE_GROUP)] }]).rowAt(T1).tiles;
      expect(course).toMatchObject({ credits: 4, colour: 'core', slot: false, classes: ['ptile', '', ''] });
      expect(slot).toMatchObject({ credits: SLOT_CREDITS, colour: ELECTIVE_COLOUR, slot: true, classes: ['ptile', 'slot', ''] });
    });

    it('shows a course outside the curriculum with no colour, credits or group', () => {
      const [tile] = planView([{ term: T1, tiles: [courseTile(1, MISSING_CODE)] }]).rowAt(T1).tiles;
      expect(tile).toMatchObject({ credits: null, colour: null, group: null, classes: ['ptile', '', ''] });
    });

    it('writes a grade taken before with one decimal', () => {
      const [tile] = planView([{ term: T1, tiles: [courseTile(1, 'ZZ101')] }], { grades: [['ZZ101', 8.25]] }).rowAt(T1).tiles;
      expect(tile!.taken).toBe(m.takenBefore('8,3'));
    });

    it('shows a failed course placed again as a retake with its last grade, and a passed one as planned', () => {
      const tiles = [courseTile(1, 'ZZ101'), courseTile(2, 'ZZ102')];
      const [failed, passed] = planView([{ term: T1, tiles }], { grades: [['ZZ101', 3.5], ['ZZ102', 8]], passed: ['ZZ102'] }).rowAt(T1).tiles;
      expect(failed!.state).toEqual({ kind: 'retake', grade: 3.5 });
      expect(passed!.state).toEqual({ kind: 'planned' });
    });

    it('lists a tile’s issues in its tip, one per line, with what is not recorded last', () => {
      const violation = issue({ code: 'prerequisite_not_met', kind: 'violation', term: T1, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] });
      const flag = issue({ code: 'already_passed', kind: 'flag', term: T1, position: 0, courseCode: 'ZZ102' });
      const unknown = issue({ code: 'offering_terms_not_recorded', kind: 'unknown', term: T1, position: 0, courseCode: 'ZZ102' });
      const v = planView([{ term: T1, tiles: [courseTile(1, 'ZZ102')] }], { report: report({ issues: [unknown, flag, violation] }) });
      const [tile] = v.rowAt(T1).tiles;
      const line = (i: PlanIssue) => `${m.kinds[i.kind]}: ${m.issue[i.code](i, v.ctx.value)}`;
      expect(tile).toMatchObject({ issues: [violation, flag], unknowns: ['offering_terms_not_recorded'] });
      expect(tile!.tip).toBe([line(violation), line(flag), m.unknownWhat(['offering_terms_not_recorded'])].join('\n'));
    });

    it('adds no "not recorded" line to the tip of a tile with nothing unrecorded', () => {
      const violation = issue({ code: 'prerequisite_not_met', kind: 'violation', term: T1, position: 0, courseCode: 'ZZ102', missingCourseCodes: ['ZZ101'] });
      const v = planView([{ term: T1, tiles: [courseTile(1, 'ZZ102')] }], { report: report({ issues: [violation] }) });
      expect(v.rowAt(T1).tiles[0]!.tip).toBe(`${m.kinds.violation}: ${m.issue.prerequisite_not_met(violation, v.ctx.value)}`);
    });
  });

  describe('requirement names in issue text', () => {
    const coverage = { ...report().coverage, groups: [{ id: ELECTIVE_GROUP, name: 'Nhóm tự chọn thử', nameEn: 'Elective test group', kind: 'elective' as const, requiredCredits: 4, credits: 0, remainingCredits: 4, met: false }], combinedMinimums: [{ id: 'zz-combined', name: 'Khối tự chọn thử', creditsMin: 8, credits: 0, remainingCredits: 8, met: false }] };

    it('names the group or the combined minimum an issue is about, from the checked report', () => {
      const { ctx } = planView([{ term: T1, tiles: [] }], { report: report({ coverage }) });
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation', requirementGroupId: ELECTIVE_GROUP }))).toBe('Nhóm tự chọn thử');
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation', combinedMinimumId: 'zz-combined' }))).toBe(m.together);
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation', requirementGroupId: UNKNOWN_GROUP }))).toBeNull();
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation', combinedMinimumId: UNKNOWN_GROUP }))).toBeNull();
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation' }))).toBeNull();
    });

    it('names nothing before the plan is checked', () => {
      const { ctx } = planView([{ term: T1, tiles: [] }]);
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation', requirementGroupId: ELECTIVE_GROUP }))).toBeNull();
      expect(ctx.value.requirementName(issue({ code: 'requirement_not_covered', kind: 'violation', combinedMinimumId: 'zz-combined' }))).toBeNull();
    });
  });

  describe('drop targets', () => {
    const board = (): Row[] => [{ term: T1, tiles: [courseTile(1, 'ZZ101')] }, { term: T2, tiles: [] }];
    const barFlag = issue({ code: 'load_below_minimum', kind: 'flag', term: T2, credits: 4, limit: 10 });

    it('marks no row while nothing is held, even with a preview left over', () => {
      const v = planView(board());
      v.previews.value = new Map([[termKey(T2), done({ kind: null, issues: [], load: null })]]);
      expect(v.dropOf(termKey(T2))).toBeNull();
    });

    it('marks the row a held tile comes from as its home', () => {
      const v = planView(board());
      v.moving.value = { key: 1 };
      expect(v.dropOf(termKey(T1))).toEqual({ tone: 'home', reason: '' });
    });

    it('marks no row whose preview has no verdict yet', () => {
      const v = planView(board());
      v.moving.value = { code: 'ZZ102' };
      v.previews.value = new Map([[termKey(T2), done(null)]]);
      expect(v.dropOf(termKey(T2))).toBeNull();
    });

    it('tones a flagged drop as a warning, with no reason when only the load bar explains it', () => {
      const v = planView(board());
      v.moving.value = { code: 'ZZ102' };
      v.previews.value = new Map([[termKey(T2), done({ kind: 'flag', issues: [barFlag], load: null })]]);
      expect(v.dropOf(termKey(T2))).toEqual({ tone: 'warn-drop', reason: '' });
    });
  });

  describe('placeholders and the preview panel', () => {
    const board = (): Row[] => [{ term: T1, tiles: [courseTile(1, 'ZZ101')] }, { term: T2, tiles: [] }];
    const heldOver = (what: Moving | null) => {
      const v = planView(board());
      v.moving.value = what;
      v.dropRow.value = termKey(T2);
      return v;
    };

    it('shows a held course in the row under the pointer only', () => {
      const v = heldOver({ code: 'ZZ102' });
      expect(v.rowAt(T2).placeholder).toEqual({ title: 'ZZ102', credits: 4, colour: 'core' });
      expect(v.rowAt(T1).placeholder).toBeNull();
    });

    it('shows a held course outside the curriculum with no credits or colour', () => {
      expect(heldOver({ code: MISSING_CODE }).rowAt(T2).placeholder).toEqual({ title: MISSING_CODE, credits: null, colour: null });
    });

    it('shows a held slot with its group, credits and colour', () => {
      const v = heldOver({ slot: ELECTIVE_GROUP, credits: SLOT_CREDITS });
      expect(v.rowAt(T2).placeholder).toEqual({ title: m.slot(ELECTIVE.name), credits: SLOT_CREDITS, colour: ELECTIVE_COLOUR });
      expect(v.panelPreview.value?.label).toBe(m.previewOf(m.slot(ELECTIVE.name), v.nameOf(T2)));
    });

    it('shows a held tile with its own title, credits and colour', () => {
      const v = heldOver({ key: 1 });
      expect(v.rowAt(T2).placeholder).toEqual({ title: 'ZZ101', credits: 4, colour: 'core' });
      expect(v.panelPreview.value?.label).toBe(m.previewOf('ZZ101', v.nameOf(T2)));
    });

    it('shows no placeholder for a held tile that is no longer on the board, or when nothing is held', () => {
      const gone = heldOver({ key: 99 });
      expect(gone.rowAt(T2).placeholder).toBeNull();
      expect(gone.panelPreview.value?.label).toBe(m.previewOf('', gone.nameOf(T2)));
      expect(heldOver(null).rowAt(T2).placeholder).toBeNull();
    });
  });

  describe('term loads', () => {
    const LOADS: PlanTermLoad[] = [
      { term: T1, kind: 'main', credits: 8, caps: { min: 10, max: 22 } },
      { term: T3, kind: 'summer', credits: 3, caps: null },
    ];
    const board = (): Row[] => [{ term: T1, tiles: [] }, { term: T3, tiles: [] }];

    it('marks the summer term, and a term with no recorded caps has no maximum', () => {
      const v = planView(board(), { report: report({ terms: LOADS }) });
      expect([v.rowAt(T1).summer, v.rowAt(T3).summer]).toEqual([false, true]);
      expect(v.rowAt(T3).load).toMatchObject({ caps: m.capsUnknown, max: null });
    });

    it('calls a load within its caps fine', () => {
      expect(planView(board(), { report: report({ terms: LOADS }) }).rowAt(T1).cap).toBe('ok');
    });

    it('reads a load as a lower bound when one of its issues says the load was not fully checked', () => {
      const issues = [issue({ code: 'load_below_minimum', kind: 'flag', term: T1, credits: 8, limit: 10 }), issue({ code: 'load_not_checked', kind: 'unknown', term: T1 })];
      expect(planView(board(), { report: report({ terms: LOADS, issues }) }).rowAt(T1).load?.atLeast).toBe(true);
    });

    it('previews an emptied term at zero credits under its own caps', () => {
      const v = planView(board(), { report: report({ terms: LOADS }) });
      v.moving.value = { key: 99 };
      v.dropRow.value = termKey(T1);
      v.previews.value = new Map([[termKey(T1), { status: 'done', attached: attachIssues(v.board.value, report()), verdict: null }]]);
      expect(v.rowAt(T1).load).toMatchObject({ credits: 0, caps: m.caps(10, 22), delta: -8 });
    });
  });

  describe('the current term', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('marks the current term only while a course is in progress in it (10:00 on 1 October 2026 in Vietnam)', () => {
      vi.useFakeTimers({ toFake: ['Date'], now: VIETNAM_10_AM_1_OCTOBER_2026 });
      expect(planView([{ term: T1, tiles: [] }]).rowAt(T1).now).toBe(false);
      expect(planView([{ term: T1, tiles: [] }], { inProgress: ['ZZ101'] }).rowAt(T1).now).toBe(true);
    });
  });
});

describe('usePlanCourses', () => {
  const CURRICULUM_2025: Curriculum = { ...CURRICULUM, id: '00000000-0000-4000-8000-0000000000c2', cohortYear: 2025, requirementGroups: [CURRICULUM.requirementGroups[0]!] };
  const OTHER_CURRICULUM = { id: CURRICULUM_2025.id, code: 'APCS2025', programCode: 'APCS', cohortYear: 2025 };
  const EMPTY_ELECTIVE = '00000000-0000-4000-8000-000000000b03';
  const UNAVAILABLE = status(409, { statusCode: 409, code: 'onboarding_required', message: 'Onboarding first' });
  const attempt = (code: string, passed: boolean) => ({ code, name: `Học phần thử ${code}`, credits: 4, result: 'graded' as const, grade: passed ? 8 : 3, passed, inProgress: false, requirementGroupId: null });
  const termSummary = (term: Term, accumulated: number, attempts: ReturnType<typeof attempt>[]): TermSummary => ({ ...degreeAudit().terms[0]!, term, cumulativeAccumulatedCredits: accumulated, attempts });

  beforeEach(() => {
    signedInPinia();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    restoreMocksAfterCheckingCalls();
  });

  async function courses(opened: Plan | null, routes: Record<string, unknown> = {}) {
    mockApi({
      'GET /programs/APCS/curricula/2024': { ...CURRICULUM, requirementGroups: [...CURRICULUM.requirementGroups, group(EMPTY_ELECTIVE, 'Tự chọn rỗng thử', 'elective', [])] },
      'GET /programs/APCS/curricula/2025': CURRICULUM_2025,
      'GET /users/me/audit': UNAVAILABLE,
      'GET /users/me/transcript': { rows: [] },
      ...routes,
    });
    const shown = ref<Plan | null>(opened);
    const loaded = usePlanCourses(shown);
    await flushPromises();
    return { ...loaded, shown };
  }

  it('loads no curriculum without a plan', async () => {
    const { curriculum } = await courses(null);
    expect(curriculum.status.value).toBe('loaded');
    expect(curriculum.data.value).toBeNull();
  });

  it('loads the curriculum of another plan when it opens', async () => {
    const { shown, curriculum } = await courses(plan());
    shown.value = plan([], { curriculum: OTHER_CURRICULUM });
    await flushPromises();
    expect(curriculum.data.value?.cohortYear).toBe(2025);
  });

  it('finds a group by its id, and offers a slot only for an elective group with courses', async () => {
    const { groupNames, slotOffers } = await courses(plan());
    expect(groupNames.value.get(ELECTIVE_GROUP)?.name).toBe(ELECTIVE.name);
    expect(slotOffers.value.map((offer) => offer.group.id)).toEqual([ELECTIVE_GROUP]);
  });

  it('knows no grade and no passed course without an audit', async () => {
    const { gradeOf, passedCodes } = await courses(plan());
    expect(gradeOf.value.size).toBe(0);
    expect(passedCodes.value.size).toBe(0);
  });

  it('sums up the terms before the current one with the courses passed in them (10:00 on 1 October 2026 in Vietnam)', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: VIETNAM_10_AM_1_OCTOBER_2026 });
    const first = { year: 2024, number: 1 } as const;
    const last = { year: 2025, number: 1 } as const;
    const audit = degreeAudit({
      groups: [auditGroup('zz-audit', 'Nhóm thử', { courses: ['ZZ101', 'ZZ414', 'ZZ777', 'ZZ102'].map((code) => auditCourse(code, { status: 'passed', result: 'graded', grade: 8 })) })],
      terms: [
        termSummary(first, 4, [attempt('ZZ101', true)]),
        termSummary({ year: 2024, number: 2 }, 8, [attempt('ZZ414', true), attempt('ZZ777', true)]),
        termSummary(last, 12, [attempt('ZZ102', false)]),
        termSummary(T1, 16, [attempt('ZZ102', true)]),
      ],
    });
    const { past, passedCodes } = await courses(plan(), { 'GET /users/me/audit': audit });
    expect(past.value).toEqual({
      span: m.pastTerms(3, termName(first, 'vi'), termName(last, 'vi')),
      accumulated: 12,
      towardTotal: 8,
      courses: [
        { code: 'ZZ101', name: 'Học phần thử ZZ101', colour: 'core', grade: 8 },
        { code: 'ZZ414', name: 'Học phần thử ZZ414', colour: ELECTIVE_COLOUR, grade: 8 },
        { code: 'ZZ777', name: 'Học phần thử ZZ777', colour: null, grade: 8 },
      ],
    });
    expect([...passedCodes.value]).toEqual(['ZZ101', 'ZZ414', 'ZZ777', 'ZZ102']);
  });

  it('counts only the passed courses of the audit as passed', async () => {
    const audit = degreeAudit({ groups: [auditGroup('zz-audit', 'Nhóm thử', { courses: [auditCourse('ZZ101', { status: 'passed' }), auditCourse('ZZ102', { status: 'failed' }), auditCourse('ZZ201', { status: 'in_progress' })] })] });
    const { passedCodes } = await courses(plan(), { 'GET /users/me/audit': audit });
    expect([...passedCodes.value]).toEqual(['ZZ101']);
  });
});
