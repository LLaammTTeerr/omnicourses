import type { DataSource, Repository } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import type { CurriculumService } from '../curriculum/curriculum.service.js';
import type { OnboardingService } from '../onboarding/onboarding.service.js';
import type { PlanPlacement } from './plan-placement.entity.js';
import type { Plan } from './plan.entity.js';
import { PlansService } from './plans.service.js';

const USER = 'u1';
const curriculum = { id: 'c1', code: 'ZZ2030', cohortYear: 2030, program: { code: 'ZZ' } };
const storedPlan = (id: string) => ({ id, userId: USER, name: `Plan ${id}`, curriculum, createdAt: new Date('2030-01-01T00:00:00Z'), updatedAt: new Date('2030-01-02T00:00:00Z') }) as unknown as Plan;
const row = (planId: string, termYear: number, termNumber: number, courseCode: string | null) => ({ planId, termYear, termNumber, courseCode }) as PlanPlacement;

function service(plans: Plan[], placements: PlanPlacement[]) {
  const planRepo = { find: vi.fn().mockResolvedValue(plans), findOne: vi.fn().mockResolvedValue(plans[0] ?? null) };
  const placementRepo = { find: vi.fn().mockResolvedValue(placements) };
  const svc = new PlansService(
    {} as DataSource,
    planRepo as unknown as Repository<Plan>,
    placementRepo as unknown as Repository<PlanPlacement>,
    {} as CurriculumService,
    {} as OnboardingService,
  );
  return { svc, planRepo, placementRepo };
}

describe('PlansService.list', () => {
  it("reads only the student's plans, oldest first with the id breaking a tie, with their curriculum and program", async () => {
    const { svc, planRepo } = service([], []);
    await svc.list(USER);
    expect(planRepo.find).toHaveBeenCalledWith({ where: { userId: USER }, relations: { curriculum: { program: true } }, order: { createdAt: 'ASC', id: 'ASC' } });
  });

  it("reads only the four placement columns a preview needs, of the student's own placements", async () => {
    const { svc, placementRepo } = service([], []);
    await svc.list(USER);
    expect(placementRepo.find).toHaveBeenCalledWith({ where: { userId: USER }, select: { planId: true, termYear: true, termNumber: true, courseCode: true } });
  });

  it('previews each plan from its own placements: distinct terms, courses, slots, and the first and last term whatever the row order', async () => {
    const { svc } = service(
      [storedPlan('p1'), storedPlan('p2'), storedPlan('p3')],
      [row('p1', 2031, 2, 'ZZ003'), row('p1', 2030, 3, null), row('p2', 2032, 1, 'ZZ009'), row('p1', 2031, 2, null), row('p1', 2030, 3, 'ZZ001'), row('p1', 2031, 1, 'ZZ002')],
    );
    const [first, second, empty] = await svc.list(USER);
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
    const { svc, planRepo, placementRepo } = service([storedPlan('p1')], []);
    await svc.find(USER, 'p1');
    expect(planRepo.findOne).toHaveBeenCalledWith({ where: { id: 'p1', userId: USER }, relations: { curriculum: { program: true } } });
    expect(placementRepo.find).toHaveBeenCalledWith({ where: { planId: 'p1' } });
  });
});
