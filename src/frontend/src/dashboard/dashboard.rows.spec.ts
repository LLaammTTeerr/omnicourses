import { describe, expect, it } from 'vitest';
import type { DegreeAudit } from '../audit/api.js';
import type { Placement } from '../plans/api.js';
import { course as planned, plan } from '../plans/testing/fixtures.js';
import { COMBINED, course, degreeAudit, GROUP_A, GROUP_C, GROUP_MATH } from '../audit/testing/fixtures.js';
import { Dashboard } from './dashboard.js';

const t = (year: number, number: 1 | 2 | 3) => ({ year, number });
const TODAY = t(2025, 1);
const slot = (groupId: string, credits: number): Placement => ({ kind: 'slot', courseCode: null, requirementGroupId: groupId, credits });
const FAILED_ZZ202 = { code: 'ZZ202', name: 'Học phần thử ZZ202', credits: 4, result: 'graded' as const, grade: 4.5, passed: false, inProgress: false, requirementGroupId: GROUP_A };
const OUTSIDE = { code: 'ZZ999', name: 'Môn ngoài chương trình thử', credits: 3, result: 'graded' as const, grade: 9, passed: true, inProgress: false, requirementGroupId: null };

function audit(change: (base: DegreeAudit) => Partial<DegreeAudit> = () => ({})): DegreeAudit {
  const base = degreeAudit();
  return { ...base, ...change(base) };
}

const dashboard = (a: DegreeAudit, terms = plan().terms) => new Dashboard({ audit: a, plan: plan(terms), today: TODAY });
const rowsNow = (d: Dashboard) => d.snapshot(d.nowIndex, 'vi').rows;
const rowOf = (d: Dashboard, key: string, index = d.nowIndex) => d.snapshot(index, 'vi').rows.find((state) => state.row.key === key)!;
const codes = (lines: readonly { code: string }[]) => lines.map((line) => line.code);

describe('the requirement rows of the dashboard', () => {
  it('links each row to its section of the audit, with its minimum and colour', () => {
    expect(dashboard(audit()).rows.map((row) => [row.key, row.hash, row.required, row.colour])).toEqual([
      [GROUP_A, `#group-${GROUP_A}`, 8, 'core'],
      [GROUP_MATH, `#group-${GROUP_MATH}`, 4, 'math'],
      [GROUP_C, `#group-${GROUP_C}`, null, 'elec'],
      [COMBINED, `#combined-${COMBINED}`, 12, 'none'],
    ]);
  });

  it('puts a combined minimum right under the groups it spans, in no hue of its own, and one that spans no known group last', () => {
    const lost = '00000000-0000-4000-8000-00000000dead';
    const twoCombined = audit((base) => ({ combinedMinimums: [{ ...base.combinedMinimums[0]!, groupIds: [lost] }, { ...base.combinedMinimums[0]!, id: GROUP_A + '-and', groupIds: [GROUP_A] }] }));
    expect(dashboard(twoCombined).rows.map((row) => [row.key, row.colour, row.kind])).toEqual([
      [GROUP_A, 'core', 'group'],
      [GROUP_A + '-and', 'none', 'together'],
      [GROUP_MATH, 'math', 'group'],
      [GROUP_C, 'elec', 'group'],
      [COMBINED, 'none', 'together'],
    ]);
  });

  it('counts credits overflowing into a group as passed there, beside its credits in progress and left', () => {
    const busy = audit((base) => ({
      groups: base.groups.map((g) => (g.id === GROUP_A ? { ...g, overflowInCredits: 2, inProgressCredits: 3, remainingCredits: 2 } : g)),
      combinedMinimums: [{ ...base.combinedMinimums[0]!, credits: 3, inProgressCredits: 6, remainingCredits: 5 }],
    }));
    expect(rowsNow(dashboard(busy)).map((state) => [state.row.key, state.d, state.c, state.left, state.unplaced])).toEqual([
      [GROUP_A, 6, 3, 2, 2],
      [GROUP_MATH, 4, 0, 0, 0],
      [GROUP_C, 0, 4, null, null],
      [COMBINED, 3, 6, 5, 5],
    ]);
  });

  it('leaves out of a row a course counted in another group, and reads its status where it counts', () => {
    const shared = audit((base) => ({ groups: base.groups.map((g) => (g.id === GROUP_A ? { ...g, courses: [course('ZZ101', { status: 'counted_in_other_group', countedInGroupId: GROUP_MATH }), ...g.courses] } : g)) }));
    const d = dashboard(shared);
    expect([d.rows.find((row) => row.key === GROUP_A)!.codes, codes(rowOf(d, GROUP_MATH).done)]).toEqual([['ZZ201', 'ZZ202'], ['ZZ101', 'ZZ090']]);
  });

  it('lists what the plan holds for a row by term, in order, and the credits left outside the plan', () => {
    const open = audit((base) => ({ groups: base.groups.map((g) => (g.id === GROUP_A ? { ...g, remainingCredits: 13, courses: [...g.courses, course('ZZ203'), course('ZZ204')] } : g)) }));
    const d = dashboard(open, [
      { term: t(2026, 1), placements: [planned('ZZ202'), planned('ZZ203')] },
      { term: t(2025, 2), placements: [slot(GROUP_A, 3), slot(GROUP_C, 4)] },
    ]);
    const todo = (key: string) => rowOf(d, key).todo.map((term) => [term.term, term.credits, term.lines.map((line) => ('code' in line ? line.code : `slot ${line.credits}`))]);
    expect([todo(GROUP_A), rowOf(d, GROUP_A).unplaced]).toEqual([
      [
        [t(2025, 2), 3, ['slot 3']],
        [t(2026, 1), 8, ['ZZ203', 'ZZ202']],
      ],
      2,
    ]);
    expect([todo(COMBINED), rowOf(d, COMBINED).unplaced]).toEqual([[[t(2025, 2), 4, ['slot 4']]], 4]);
  });

  it('names the compulsory courses the plan does not hold yet, and none for an elective group', () => {
    const base = audit((b) => ({ groups: b.groups.map((g) => ({ ...g, courses: [...g.courses, course(`${g.id === GROUP_C ? 'ZZ4' : 'ZZ2'}50`), course(`${g.id === GROUP_C ? 'ZZ4' : 'ZZ2'}51`)] })) }));
    const d = dashboard(base, [{ term: t(2025, 2), placements: [planned('ZZ250')] }]);
    expect([codes(rowOf(d, GROUP_A).missing), codes(rowOf(d, GROUP_C).missing)]).toEqual([['ZZ251'], []]);
  });

  it('moves a failed course the plan takes again from failed to planned, only from now on', () => {
    const again = dashboard(audit(), [{ term: t(2025, 2), placements: [planned('ZZ202')] }]);
    expect([codes(rowOf(again, GROUP_A).fail), rowOf(again, GROUP_A).todo.flatMap((todo) => todo.lines.map((line) => ('code' in line ? line.code : 'slot')))]).toEqual([[], ['ZZ202']]);
    expect([codes(rowOf(again, GROUP_A, 0).fail), rowOf(again, GROUP_A, 0).todo]).toEqual([['ZZ202'], []]);
    expect(codes(rowOf(dashboard(audit()), GROUP_A).fail)).toEqual(['ZZ202']);
  });

  it('marks a course as taken again only when that very course has a failed attempt', () => {
    const failedOnce = audit((base) => ({ terms: [{ ...base.terms[0]!, attempts: [...base.terms[0]!.attempts, FAILED_ZZ202] }] }));
    const row = rowOf(dashboard(failedOnce, []), GROUP_A);
    expect([...row.done, ...row.fail].map((line) => [line.code, line.retaken])).toEqual([
      ['ZZ201', false],
      ['ZZ202', true],
    ]);
  });
});

describe('the names and colours of courses', () => {
  const withOutside = () => audit((base) => ({ terms: [{ ...base.terms[0]!, attempts: [...base.terms[0]!.attempts, OUTSIDE] }] }));

  it('names a course in the language asked, falling back to Vietnamese, then the transcript, then its code', () => {
    const d = dashboard(withOutside());
    expect([d.name('ZZ414', 'en'), d.name('ZZ414', 'vi'), d.name('ZZ201', 'en'), d.name('ZZ999', 'en'), d.name('ZZ000', 'vi')]).toEqual([
      'Test elective ZZ414',
      'Học phần thử ZZ414',
      'Học phần thử ZZ201',
      OUTSIDE.name,
      'ZZ000',
    ]);
  });

  it('draws a course that counts toward no row without a colour or a link', () => {
    const d = dashboard(withOutside());
    const course = d.snapshot(0, 'vi').courses.find((c) => c.code === OUTSIDE.code)!;
    const cell = d.strip('vi')[0]!.cells.find((c) => c.code === OUTSIDE.code)!;
    expect([course.colour, course.rowHash, course.name, cell.colour]).toEqual(['none', null, OUTSIDE.name, 'none']);
  });
});
