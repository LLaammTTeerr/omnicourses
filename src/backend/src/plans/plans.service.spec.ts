import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { type DataSource, getMetadataArgsStorage, type Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { CurriculumService } from '../curriculum/curriculum.service.js';
import type { OnboardingService } from '../onboarding/onboarding.service.js';
import type { BoardTerm, Placement } from '../rules/types.js';
import { toTerm } from '../terms/term.js';
import { PlanPlacement } from './plan-placement.entity.js';
import { Plan } from './plan.entity.js';
import { PlansService } from './plans.service.js';

const course = (courseCode: string): Placement => ({ kind: 'course', courseCode, requirementGroupId: null, credits: null });
const slot = (requirementGroupId: string): Placement => ({ kind: 'slot', courseCode: null, requirementGroupId, credits: 3 });
const board = (...placements: Placement[]): BoardTerm[] => [{ term: { year: 2030, number: 1 }, placements }];

const storedPlan = {
  id: 'p1',
  userId: 'u1',
  name: 'Main plan',
  curriculum: { id: 'c1', code: 'ZZ2030', cohortYear: 2030, program: { code: 'ZZ' } },
  createdAt: new Date('2030-01-01T00:00:00Z'),
  updatedAt: new Date('2030-01-02T00:00:00Z'),
} as unknown as Plan;
const storedPlanWithId = (id: string): Plan => ({ ...storedPlan, id, name: `Plan ${id}` });
const row = (planId: string, termYear: number, termNumber: number, courseCode: string | null) => ({ planId, termYear, termNumber, courseCode }) as PlanPlacement;

function service(found: { curriculumId?: string | null; plan?: Plan | null; plans?: Plan[]; placements?: PlanPlacement[]; affected?: number; offered?: boolean; planCount?: number } = {}) {
  const tx = {
    count: vi.fn().mockResolvedValue(found.planCount ?? 0),
    insert: vi.fn().mockResolvedValue({ identifiers: [{ id: 'p1' }] }),
    findBy: vi.fn().mockResolvedValue([]),
    delete: vi.fn(),
    query: vi.fn().mockResolvedValue([{ curriculum_id: 'c1', name: 'Main plan', program_code: 'ZZ', cohort_year: 2030, updated_at: storedPlan.updatedAt }]),
    getRepository: (entity: unknown) => (entity === Plan ? plans : placements),
  };
  const db = { transaction: vi.fn((work: (t: typeof tx) => unknown) => work(tx)) } as unknown as DataSource;
  const plans = {
    find: vi.fn().mockResolvedValue(found.plans ?? [storedPlan]),
    findOne: vi.fn().mockResolvedValue(found.plan === undefined ? storedPlan : found.plan),
    update: vi.fn().mockResolvedValue({ affected: found.affected ?? 1 }),
    delete: vi.fn().mockResolvedValue({ affected: found.affected ?? 1 }),
  };
  const placements = { find: vi.fn().mockResolvedValue(found.placements ?? []) };
  const curriculum = {
    findCurriculumId: vi.fn().mockResolvedValue(found.curriculumId === undefined ? 'c1' : found.curriculumId),
    catalogCourses: vi.fn().mockResolvedValue(new Map(['ZZ001', 'ZZ002'].map((code) => [code, { nameVi: code, nameEn: null, credits: 4 }]))),
    requirementGroupIds: vi.fn().mockResolvedValue(new Set(['g1'])),
  };
  const onboarding = { offers: vi.fn().mockResolvedValue(found.offered ?? true) };
  const svc = new PlansService(
    db,
    plans as unknown as Repository<Plan>,
    placements as unknown as Repository<PlanPlacement>,
    curriculum as unknown as CurriculumService,
    onboarding as unknown as OnboardingService,
  );
  return { svc, tx, plans, placements, curriculum, onboarding };
}

const create = (svc: PlansService, terms?: BoardTerm[]) => svc.create('u1', { name: 'Main plan', programCode: 'ZZ', cohortYear: 2030, ...(terms === undefined ? {} : { terms }) });

const USER_ROW_LOCK = ['SELECT 1 FROM "users" WHERE "id" = $1 FOR NO KEY UPDATE', ['u1']];

function queriesBeforeCounting({ query, count }: ReturnType<typeof service>['tx']): unknown[][] {
  const counted = count.mock.invocationCallOrder[0] ?? -Infinity;
  return query.mock.calls.filter((_, i) => (query.mock.invocationCallOrder[i] ?? Infinity) < counted);
}

describe('PlansService', () => {
  it('creates a plan with its placements against the cohort’s curriculum', async () => {
    const { svc, tx } = service();
    const plan = await create(svc, board(course('ZZ001'), slot('g1')));
    expect(tx.insert).toHaveBeenNthCalledWith(1, expect.anything(), { userId: 'u1', curriculumId: 'c1', name: 'Main plan' });
    expect(tx.insert).toHaveBeenNthCalledWith(2, expect.anything(), [
      { planId: 'p1', userId: 'u1', termYear: 2030, termNumber: 1, position: 0, courseCode: 'ZZ001', requirementGroupId: null, slotCredits: null },
      { planId: 'p1', userId: 'u1', termYear: 2030, termNumber: 1, position: 1, courseCode: null, requirementGroupId: 'g1', slotCredits: 3 },
    ]);
    expect(plan).toEqual({
      id: 'p1',
      name: 'Main plan',
      curriculum: { id: 'c1', code: 'ZZ2030', programCode: 'ZZ', cohortYear: 2030 },
      createdAt: storedPlan.createdAt,
      updatedAt: storedPlan.updatedAt,
      terms: [],
    });
  });

  it('inserts no placement row for an empty plan', async () => {
    const { svc, tx } = service();
    await create(svc);
    expect(tx.insert).toHaveBeenCalledTimes(1);
  });

  it('refuses an unknown curriculum, an unknown course, another curriculum’s group and a course placed twice, writing nothing', async () => {
    const cases: [ReturnType<typeof service>, BoardTerm[] | undefined, RegExp, string][] = [
      [service({ curriculumId: null }), undefined, /No curriculum/, 'curriculum_not_found'],
      [service(), board(course('ZZ001'), course('ZZ009')), /ZZ009/, 'unknown_course'],
      [service(), board(slot('g9')), /g9 is not in the plan's curriculum/, 'requirement_group_not_in_curriculum'],
      [service(), [...board(course('ZZ001')), { term: { year: 2030, number: 2 }, placements: [course('ZZ001')] }], /course ZZ001 is placed twice/, 'validation_failed'],
    ];
    for (const [{ svc, tx }, terms, message, code] of cases) {
      const error = await create(svc, terms).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(BadRequestException);
      expect(JSON.stringify((error as BadRequestException).getResponse())).toMatch(message);
      expect((error as BadRequestException).getResponse()).toMatchObject({ statusCode: 400, code });
      expect(tx.insert).not.toHaveBeenCalled();
    }
  });

  it('refuses a new plan for a cohort onboarding does not offer, before it reads the catalog or writes anything', async () => {
    const { svc, tx, curriculum, onboarding } = service({ offered: false });
    const error = await create(svc, board(course('ZZ001'))).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(JSON.stringify((error as BadRequestException).getResponse())).toMatch(/Onboarding does not offer ZZ 2030/);
    expect((error as BadRequestException).getResponse()).toMatchObject({ code: 'program_not_offered' });
    expect(onboarding.offers).toHaveBeenCalledWith('ZZ', 2030);
    expect(curriculum.findCurriculumId).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
  });

  it('copies a plan whose cohort onboarding no longer offers, without asking whether it does (#427)', async () => {
    const { svc, tx, onboarding } = service({ offered: false });
    await expect(svc.duplicate('u1', 'p1')).resolves.toMatchObject({ id: expect.any(String) });
    expect(onboarding.offers).not.toHaveBeenCalled();
    expect(tx.insert).toHaveBeenCalledTimes(1);
  });

  it('keeps reading, renaming, filling and deleting a saved plan whose cohort onboarding does not offer', async () => {
    const { svc, tx, onboarding } = service({ offered: false });
    await expect(svc.get('u1', 'p1')).resolves.toMatchObject({ id: 'p1' });
    await expect(svc.list('u1')).resolves.toHaveLength(1);
    await expect(svc.rename('u1', 'p1', 'Renamed')).resolves.toMatchObject({ id: 'p1' });
    await expect(svc.replacePlacements('u1', 'p1', board(course('ZZ001')))).resolves.toMatchObject({ id: 'p1' });
    await expect(svc.delete('u1', 'p1')).resolves.toBeUndefined();
    expect(tx.insert).toHaveBeenCalledTimes(1);
    expect(onboarding.offers).not.toHaveBeenCalled();
  });

  it('asks the catalog nothing about groups when the board has no slot, and allows a course outside the curriculum', async () => {
    const { svc, curriculum } = service();
    await create(svc, board(course('ZZ002')));
    expect(curriculum.requirementGroupIds).not.toHaveBeenCalled();
  });

  it('finds an owned plan, or null for one that is missing or someone else’s, writing nothing', async () => {
    const owned = service();
    await expect(owned.svc.find('u1', 'p1')).resolves.toMatchObject({ id: 'p1', name: 'Main plan', terms: [] });
    expect(owned.plans.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', userId: 'u1' } }));
    const missing = service({ plan: null });
    await expect(missing.svc.find('u2', 'p1')).resolves.toBeNull();
    expect(missing.plans.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'p1', userId: 'u2' } }));
    for (const { tx, plans } of [owned, missing]) {
      expect(tx.insert).not.toHaveBeenCalled();
      expect(tx.delete).not.toHaveBeenCalled();
      expect(plans.update).not.toHaveBeenCalled();
      expect(plans.delete).not.toHaveBeenCalled();
    }
  });

  it('answers 404 for a plan that is missing or someone else’s', async () => {
    const missing = service({ plan: null, affected: 0 });
    await expect(missing.svc.get('u2', 'p1')).rejects.toBeInstanceOf(NotFoundException);
    await expect(missing.svc.rename('u2', 'p1', 'x')).rejects.toBeInstanceOf(NotFoundException);
    await expect(missing.svc.delete('u2', 'p1')).rejects.toBeInstanceOf(NotFoundException);
    expect(missing.plans.update).toHaveBeenCalledWith({ id: 'p1', userId: 'u2' }, { name: 'x' });
    expect(missing.plans.delete).toHaveBeenCalledWith({ id: 'p1', userId: 'u2' });

    const locked = service();
    locked.tx.query.mockResolvedValue([]);
    await expect(locked.svc.replacePlacements('u2', 'p1', [])).rejects.toBeInstanceOf(NotFoundException);
    await expect(locked.svc.duplicate('u2', 'p1')).rejects.toBeInstanceOf(NotFoundException);
    expect(locked.tx.delete).not.toHaveBeenCalled();
    expect(locked.tx.insert).not.toHaveBeenCalled();
  });

  it('replaces the placements of an owned plan and marks it changed', async () => {
    const { svc, tx } = service();
    await svc.replacePlacements('u1', 'p1', board(course('ZZ001')));
    expect(tx.query.mock.calls[0]).toEqual([expect.stringContaining('FOR NO KEY UPDATE'), ['p1', 'u1']]);
    expect(tx.delete).toHaveBeenCalledWith(expect.anything(), { planId: 'p1' });
    expect(tx.insert.mock.calls[0]![1]).toEqual([expect.objectContaining({ planId: 'p1', userId: 'u1', courseCode: 'ZZ001', position: 0 })]);
  });

  it('replaces the placements only when the plan is still the copy the board was edited from (#531)', async () => {
    const { svc, tx } = service();
    const error = await svc.replacePlacements('u1', 'p1', board(course('ZZ001')), new Date('2030-01-01T00:00:00Z')).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({ statusCode: 409, code: 'plan_changed' });
    expect(tx.delete).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
    await expect(svc.replacePlacements('u1', 'p1', board(course('ZZ001')), new Date(storedPlan.updatedAt))).resolves.toMatchObject({ id: 'p1' });
  });

  it('copies a plan under the original name unless given one', async () => {
    const { svc, tx } = service();
    await svc.duplicate('u1', 'p1');
    expect(tx.insert).toHaveBeenCalledWith(expect.anything(), { userId: 'u1', curriculumId: 'c1', name: 'Main plan' });
    await svc.duplicate('u1', 'p1', 'What if');
    expect(tx.insert).toHaveBeenLastCalledWith(expect.anything(), { userId: 'u1', curriculumId: 'c1', name: 'What if' });
  });

  it('copies every column of a placement except its id and its plan', async () => {
    const { svc, tx } = service();
    const columns = getMetadataArgsStorage().filterColumns(PlanPlacement).map(({ propertyName }) => propertyName);
    const saved = Object.fromEntries(columns.map((column) => [column, `saved ${column}`]));
    tx.findBy.mockResolvedValue([saved]);
    tx.insert.mockResolvedValue({ identifiers: [{ id: 'copy' }] });
    await svc.duplicate('u1', 'p1');
    const { id: _id, ...copied } = saved;
    expect(tx.findBy).toHaveBeenCalledWith(PlanPlacement, { planId: 'p1' });
    expect(tx.insert).toHaveBeenLastCalledWith(PlanPlacement, [{ ...copied, planId: 'copy' }]);
  });

  it('validates catalog courses and requirement groups inside the write transaction on create and replacePlacements', async () => {
    const created = service();
    await create(created.svc, board(course('ZZ001'), slot('g1')));
    expect(created.curriculum.catalogCourses).toHaveBeenCalledWith(['ZZ001'], created.tx);
    expect(created.curriculum.requirementGroupIds).toHaveBeenCalledWith('c1', created.tx);

    const replaced = service();
    await replaced.svc.replacePlacements('u1', 'p1', board(course('ZZ002'), slot('g1')));
    expect(replaced.curriculum.catalogCourses).toHaveBeenCalledWith(['ZZ002'], replaced.tx);
    expect(replaced.curriculum.requirementGroupIds).toHaveBeenCalledWith('c1', replaced.tx);
  });

  it('locks the user row before counting plans and caps a student at 50 plans on create and duplicate', async () => {
    const creating = service({ planCount: 49 });
    await expect(create(creating.svc)).resolves.toMatchObject({ id: 'p1' });
    expect(queriesBeforeCounting(creating.tx)).toEqual([USER_ROW_LOCK]);
    expect(creating.tx.insert).toHaveBeenCalledTimes(1);

    const duplicating = service({ planCount: 49 });
    await expect(duplicating.svc.duplicate('u1', 'p1')).resolves.toMatchObject({ id: 'p1' });
    expect(queriesBeforeCounting(duplicating.tx)).toContainEqual(USER_ROW_LOCK);
    expect(duplicating.tx.insert).toHaveBeenCalledTimes(1);

    const atCapCreate = service({ planCount: 50 });
    await expect(create(atCapCreate.svc)).rejects.toThrow(new BadRequestException({ statusCode: 400, code: 'plan_limit_reached', message: 'A student may keep at most 50 plans' }));
    expect(atCapCreate.tx.insert).not.toHaveBeenCalled();

    const atCapDuplicate = service({ planCount: 50 });
    await expect(atCapDuplicate.svc.duplicate('u1', 'p1')).rejects.toThrow(new BadRequestException({ statusCode: 400, code: 'plan_limit_reached', message: 'A student may keep at most 50 plans' }));
    expect(atCapDuplicate.tx.insert).not.toHaveBeenCalled();
  });
});

describe('PlansService board previews', () => {
  const TARGET_1 = toTerm(2030, 1);
  const TARGET_2 = toTerm(2030, 2);

  it('shows the plan with the board sent in place of the saved one, and writes nothing', async () => {
    const { svc, tx, plans } = service();
    const terms = board(course('ZZ001'));
    const preview = await svc.withBoard('u1', 'p1', terms);
    expect(preview.terms).toBe(terms);
    expect(preview.id).toBe('p1');
    expect(tx.insert).not.toHaveBeenCalled();
    expect(plans.update).not.toHaveBeenCalled();
  });

  it('refuses a preview board with a course placed twice or an unknown course', async () => {
    const { svc } = service();
    await expect(svc.withBoard('u1', 'p1', board(course('ZZ001'), course('ZZ001')))).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.withBoard('u1', 'p1', board(course('ZZ404')))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('answers 404 for a preview of a plan that is missing', async () => {
    const { svc } = service({ plan: null });
    await expect(svc.withBoard('u1', 'p1', board())).rejects.toBeInstanceOf(NotFoundException);
  });

  it('builds one board per target with the placement dropped on it', async () => {
    const { svc } = service();
    const { plan, boards } = await svc.dropBoards('u1', 'p1', board(course('ZZ001')), course('ZZ002'), [TARGET_1, TARGET_2]);
    expect(plan.id).toBe('p1');
    expect(boards).toEqual([
      [{ term: TARGET_1, placements: [course('ZZ001'), course('ZZ002')] }],
      [
        { term: TARGET_1, placements: [course('ZZ001')] },
        { term: TARGET_2, placements: [course('ZZ002')] },
      ],
    ]);
  });

  it('refuses a target term listed twice before it reads the plan', async () => {
    const { svc, plans } = service();
    await expect(svc.dropBoards('u1', 'p1', board(), course('ZZ002'), [TARGET_1, TARGET_1])).rejects.toBeInstanceOf(BadRequestException);
    expect(plans.findOne).not.toHaveBeenCalled();
  });

  it('refuses a drop that would place a course twice', async () => {
    const { svc } = service();
    await expect(svc.dropBoards('u1', 'p1', board(course('ZZ001')), course('ZZ001'), [TARGET_1])).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('PlansService.list', () => {
  it("reads only the student's plans, oldest first with the id breaking a tie, with their curriculum and program", async () => {
    const { svc, plans } = service({ plans: [] });
    await svc.list('u1');
    expect(plans.find).toHaveBeenCalledExactlyOnceWith({ where: { userId: 'u1' }, relations: { curriculum: { program: true } }, order: { createdAt: 'ASC', id: 'ASC' } });
  });

  it("reads only the four placement columns a preview needs, of the student's own placements", async () => {
    const { svc, placements } = service({ plans: [] });
    await svc.list('u1');
    expect(placements.find).toHaveBeenCalledExactlyOnceWith({ where: { userId: 'u1' }, select: { planId: true, termYear: true, termNumber: true, courseCode: true } });
  });

  it('previews each plan from its own placements: distinct terms, courses, slots, and the first and last term whatever the row order', async () => {
    const { svc } = service({
      plans: [storedPlanWithId('p1'), storedPlanWithId('p2'), storedPlanWithId('p3')],
      placements: [row('p1', 2031, 2, 'ZZ003'), row('p1', 2030, 3, null), row('p2', 2032, 1, 'ZZ009'), row('p1', 2031, 2, null), row('p1', 2030, 3, 'ZZ001'), row('p1', 2031, 1, 'ZZ002')],
    });
    const [first, second, empty] = await svc.list('u1');
    expect(first).toEqual({
      id: 'p1',
      name: 'Plan p1',
      curriculum: { id: 'c1', code: 'ZZ2030', programCode: 'ZZ', cohortYear: 2030 },
      createdAt: new Date('2030-01-01T00:00:00Z'),
      updatedAt: new Date('2030-01-02T00:00:00Z'),
      preview: { termCount: 3, courseCount: 3, slotCount: 2, firstTerm: { year: 2030, number: 3 }, lastTerm: { year: 2031, number: 2 } },
    });
    expect(second!.preview).toEqual({ termCount: 1, courseCount: 1, slotCount: 0, firstTerm: { year: 2032, number: 1 }, lastTerm: { year: 2032, number: 1 } });
    expect(empty!.preview).toEqual({ termCount: 0, courseCount: 0, slotCount: 0, firstTerm: null, lastTerm: null });
  });
});

describe('PlansService.find', () => {
  it("reads the plan with its curriculum and program, and only that plan's placements", async () => {
    const { svc, plans, placements } = service();
    await svc.find('u1', 'p1');
    expect(plans.findOne).toHaveBeenCalledWith({ where: { id: 'p1', userId: 'u1' }, relations: { curriculum: { program: true } } });
    expect(placements.find).toHaveBeenCalledWith({ where: { planId: 'p1' } });
  });
});
