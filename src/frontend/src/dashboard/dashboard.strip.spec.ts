import { describe, expect, it } from 'vitest';
import type { Placement, PlanTerm } from '../plans/api.js';
import { course, plan } from '../plans/testing/fixtures.js';
import type { Term } from '../terms.js';
import { course as covered, degreeAudit, GROUP_A, GROUP_C } from '../audit/testing/fixtures.js';
import { Dashboard } from './dashboard.js';

const t = (year: number, number: 1 | 2 | 3): Term => ({ year, number });
const TODAY = t(2025, 1);
const slot = (groupId: string | null, credits: number | null): Placement => ({ kind: 'slot', courseCode: null, requirementGroupId: groupId, credits });

const NOT_IN_CURRICULUM = 'ZZ000';

const dashboardOf = (terms: PlanTerm[]) => new Dashboard({ audit: degreeAudit(), plan: plan(terms), today: TODAY });

describe('the term strip ahead of now', () => {
  it('shows the planned terms after now in order, only with what is left to pass, each cell in the colour of its row', () => {
    const d = dashboardOf([
      { term: t(2026, 1), placements: [course('ZZ201'), course('ZZ414'), course('ZZ202'), slot(GROUP_C, 4)] },
      { term: t(2025, 2), placements: [slot(null, null)] },
      { term: t(2025, 3), placements: [course('ZZ201')] },
      { term: TODAY, placements: [course('ZZ202')] },
    ]);
    const colourOf = (key: string) => d.rows.find((row) => row.key === key)!.colour;
    const ahead = d.strip('vi').filter((term) => !term.now && term.index === null);
    expect(ahead.map((term) => [term.term, term.credits, term.cells.map((cell) => [cell.code, cell.name, cell.colour, cell.state])])).toEqual([
      [t(2025, 2), 0, [['', '', 'none', 'todo']]],
      [t(2026, 1), 8, [['ZZ202', 'Học phần thử ZZ202', colourOf(GROUP_A), 'todo'], ['', '', colourOf(GROUP_C), 'todo']]],
    ]);
  });

  it('still draws the terms ahead when the plan holds a course the curriculum does not have', () => {
    expect(dashboardOf([{ term: t(2026, 1), placements: [course(NOT_IN_CURRICULUM), course('ZZ202')] }]).strip('vi').at(-1)!.cells.map((cell) => cell.code)).toContain('ZZ202');
  });

  it('draws a planned course outside the curriculum with its catalog credits and name, in the no-row colour (#618)', () => {
    const outside = { code: NOT_IN_CURRICULUM, nameVi: 'Môn ngoài', nameEn: 'Outside course', credits: 3, theoryPeriods: null, labPeriods: null, exercisePeriods: null, projectPeriods: null };
    const planned = plan([{ term: t(2026, 1), placements: [course(NOT_IN_CURRICULUM), course('ZZ202')] }]);
    const d = new Dashboard({ audit: degreeAudit(), plan: planned, today: TODAY, catalog: new Map([[outside.code, outside]]) });
    const ahead = d.strip('en').at(-1)!;
    expect(d.plannedOutsideCurriculum()).toEqual([NOT_IN_CURRICULUM]);
    expect(ahead.cells[0]).toEqual({ code: NOT_IN_CURRICULUM, name: 'Outside course', credits: 3, colour: 'none', state: 'todo' });
    expect(ahead.credits).toBe(3 + ahead.cells[1]!.credits);
  });

  it('draws a planned course of a group without a minimum in the hue of that group', () => {
    const base = degreeAudit();
    const groups = base.groups.map((g) => (g.id === GROUP_C ? { ...g, courses: [...g.courses, covered('ZZ415')] } : g));
    const d = new Dashboard({ audit: { ...base, groups, combinedMinimums: [] }, plan: plan([{ term: t(2026, 1), placements: [course('ZZ415')] }]), today: TODAY });
    expect(d.strip('vi').at(-1)!.cells.map((cell) => [cell.code, cell.colour])).toEqual([['ZZ415', 'elec']]);
  });
});

describe('the term now', () => {
  it('lists no course for now when the transcript has no term for it', () => {
    const d = dashboardOf([]);
    expect([d.snapshot(d.nowIndex, 'vi').courses, d.strip('vi').find((term) => term.now)!.cells]).toEqual([[], []]);
  });

  it('is the latest term with a course in progress, even when the calendar has moved on', () => {
    const base = degreeAudit();
    const inProgress = { ...base.terms[0]!, term: t(2024, 3), inProgressCourseCodes: ['ZZ414'] };
    expect(new Dashboard({ audit: { ...base, terms: [base.terms[0]!, inProgress] }, plan: null, today: TODAY }).liveTerm).toEqual(t(2024, 3));
  });
});
