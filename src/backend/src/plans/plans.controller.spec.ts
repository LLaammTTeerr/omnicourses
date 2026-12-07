import { describe, expect, it, vi } from 'vitest';
import { RulesService } from '../rules/rules.service.js';
import { User } from '../users/user.entity.js';
import { Clock } from '../config/clock.js';
import { PlanGeneratorService } from './plan-generator.service.js';
import type { PlanBoardDto, PlanDropPreviewDto, PlanDto } from './plans.dto.js';
import { PlansController } from './plans.controller.js';
import { PlansService } from './plans.service.js';

const user = { id: '00000000-0000-4000-8000-0000000000aa' } as User;
const PLAN_ID = '00000000-0000-4000-8000-0000000000bb';
const plan = { id: PLAN_ID, name: 'Synthetic plan', terms: [] } as unknown as PlanDto;
const issues = { issues: [] };
const term = { year: 2027, number: 1 };

function setup() {
  const plans = {
    list: vi.fn().mockResolvedValue([plan]),
    create: vi.fn().mockResolvedValue(plan),
    get: vi.fn().mockResolvedValue(plan),
    withBoard: vi.fn().mockResolvedValue(plan),
    dropBoards: vi.fn().mockResolvedValue({ plan, boards: [[], []] }),
    rename: vi.fn().mockResolvedValue(plan),
    duplicate: vi.fn().mockResolvedValue(plan),
    replacePlacements: vi.fn().mockResolvedValue(plan),
    delete: vi.fn().mockResolvedValue(undefined),
  };
  const rules = { issuesFor: vi.fn().mockResolvedValue(issues), issuesForBoards: vi.fn().mockResolvedValue([{ id: 'first' }, { id: 'second' }]) };
  return { plans, rules, controller: new PlansController(plans as unknown as PlansService, rules as unknown as RulesService, new PlanGeneratorService(new Clock())) };
}

describe('PlansController', () => {
  it('lists the plans of the signed-in user', async () => {
    const { plans, controller } = setup();
    await expect(controller.list(user)).resolves.toEqual({ plans: [plan] });
    expect(plans.list).toHaveBeenCalledWith(user.id);
  });

  it('lists no plans as an empty list', async () => {
    const { plans, controller } = setup();
    plans.list.mockResolvedValueOnce([]);
    await expect(controller.list(user)).resolves.toEqual({ plans: [] });
  });

  it('creates, reads, renames and duplicates a plan for the signed-in user', async () => {
    const { plans, controller } = setup();
    const created = { name: 'New' } as never;
    await expect(controller.create(user, created)).resolves.toBe(plan);
    expect(plans.create).toHaveBeenCalledWith(user.id, created);
    await expect(controller.get(user, PLAN_ID)).resolves.toBe(plan);
    expect(plans.get).toHaveBeenCalledWith(user.id, PLAN_ID);
    await controller.rename(user, PLAN_ID, { name: 'Renamed' });
    expect(plans.rename).toHaveBeenCalledWith(user.id, PLAN_ID, 'Renamed');
    await controller.duplicate(user, PLAN_ID, { name: 'Copy' });
    expect(plans.duplicate).toHaveBeenCalledWith(user.id, PLAN_ID, 'Copy');
  });

  it('checks the saved plan against the rules for its owner', async () => {
    const { plans, rules, controller } = setup();
    await expect(controller.issuesOf(user, PLAN_ID)).resolves.toBe(issues);
    expect(plans.get).toHaveBeenCalledWith(user.id, PLAN_ID);
    expect(rules.issuesFor).toHaveBeenCalledWith(plan, user.id);
  });

  it('checks a board that is sent in place of the saved one, and saves nothing', async () => {
    const { plans, rules, controller } = setup();
    const board = { terms: [{ term, placements: [] }] } as unknown as PlanBoardDto;
    const withBoard = { ...plan, terms: board.terms } as unknown as PlanDto;
    plans.withBoard.mockResolvedValueOnce(withBoard);
    await expect(controller.previewIssues(user, PLAN_ID, board)).resolves.toBe(issues);
    expect(plans.withBoard).toHaveBeenCalledWith(user.id, PLAN_ID, board.terms);
    expect(rules.issuesFor).toHaveBeenCalledWith(withBoard, user.id);
    expect(plans.replacePlacements).not.toHaveBeenCalled();
  });

  it('answers one report per drop target, in the order of the targets', async () => {
    const { plans, rules, controller } = setup();
    const targets = [term, { year: 2027, number: 2 }];
    const dto = { terms: [], placement: { courseCode: 'ZZ101' }, targets } as unknown as PlanDropPreviewDto;
    await expect(controller.previewDrops(user, PLAN_ID, dto)).resolves.toEqual({
      reports: [
        { term: targets[0], issues: { id: 'first' } },
        { term: targets[1], issues: { id: 'second' } },
      ],
    });
    expect(plans.dropBoards).toHaveBeenCalledWith(user.id, PLAN_ID, dto.terms, dto.placement, targets);
    expect(rules.issuesForBoards).toHaveBeenCalledWith(plan, [[], []], user.id);
  });

  it('does not check any board when the drop is refused', async () => {
    const { plans, rules, controller } = setup();
    plans.dropBoards.mockRejectedValueOnce(new Error('validation_failed'));
    await expect(controller.previewDrops(user, PLAN_ID, { terms: [], placement: {}, targets: [term] } as unknown as PlanDropPreviewDto)).rejects.toThrow('validation_failed');
    expect(rules.issuesForBoards).not.toHaveBeenCalled();
  });

  it('saves the board and returns the plan with its check', async () => {
    const { plans, rules, controller } = setup();
    const board = { terms: [] } as unknown as PlanBoardDto;
    await expect(controller.replacePlacements(user, PLAN_ID, board)).resolves.toEqual({ ...plan, check: issues });
    expect(plans.replacePlacements).toHaveBeenCalledWith(user.id, PLAN_ID, board.terms);
    expect(rules.issuesFor).toHaveBeenCalledWith(plan, user.id);
  });

  it('does not check a board that failed to save', async () => {
    const { plans, rules, controller } = setup();
    plans.replacePlacements.mockRejectedValueOnce(new Error('unknown_course'));
    await expect(controller.replacePlacements(user, PLAN_ID, { terms: [] } as unknown as PlanBoardDto)).rejects.toThrow('unknown_course');
    expect(rules.issuesFor).not.toHaveBeenCalled();
  });

  it('deletes a plan and answers nothing', async () => {
    const { plans, controller } = setup();
    await expect(controller.delete(user, PLAN_ID)).resolves.toBeUndefined();
    expect(plans.delete).toHaveBeenCalledWith(user.id, PLAN_ID);
  });

  it('passes a not found failure on to the caller', async () => {
    const { plans, controller } = setup();
    plans.get.mockRejectedValueOnce(new Error('not_found'));
    await expect(controller.get(user, PLAN_ID)).rejects.toThrow('not_found');
  });
});
