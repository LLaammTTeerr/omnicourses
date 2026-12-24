import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { validationFailed } from '../common/api-errors.js';
import { groupBy } from '../common/collections.js';
import { CurriculumService } from '../curriculum/curriculum.service.js';
import { OnboardingService } from '../onboarding/onboarding.service.js';
import { courseCodesOf } from '../rules/plan-issues.js';
import type { BoardTerm, Placement } from '../rules/types.js';
import { compareTerms, type Term, termKey, toTerm } from '../terms/term.js';
import { lockAccountRow, ROW_LOCK } from '../users/account-state.js';
import { boardProblems, groupIdsOf, toBoard, toRows, withPlacement } from './plan-board.js';
import { noCurriculumForPlan, planChanged, planLimitReached, planNotFound, programNotOffered, requirementGroupsNotInCurriculum, unknownCourses } from './plan-errors.js';
import { PlanPlacement } from './plan-placement.entity.js';
import { Plan } from './plan.entity.js';
import { PlanDto, PlanListItemDto, PlanPreviewDto, PlanSummaryDto } from './plans.dto.js';

export const MAX_PLANS_PER_USER = 50;

@Injectable()
export class PlansService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(Plan) private readonly plans: Repository<Plan>,
    @InjectRepository(PlanPlacement) private readonly placements: Repository<PlanPlacement>,
    private readonly curriculum: CurriculumService,
    private readonly onboarding: OnboardingService,
  ) {}

  async list(userId: string): Promise<PlanListItemDto[]> {
    const rows = await this.plans.find({ where: { userId }, relations: { curriculum: { program: true } }, order: { createdAt: 'ASC', id: 'ASC' } });
    const placements = await this.placements.find({ where: { userId }, select: { planId: true, termYear: true, termNumber: true, courseCode: true } });
    const byPlan = groupBy(placements, (p) => p.planId);
    return rows.map((plan) => ({ ...summary(plan), preview: preview(byPlan.get(plan.id) ?? []) }));
  }

  async find(userId: string, planId: string, manager?: EntityManager): Promise<PlanDto | null> {
    const plans = manager?.getRepository(Plan) ?? this.plans;
    const placements = manager?.getRepository(PlanPlacement) ?? this.placements;
    const plan = await plans.findOne({ where: { id: planId, userId }, relations: { curriculum: { program: true } } });
    if (!plan) return null;
    const rows = await placements.find({ where: { planId } });
    return { ...summary(plan), terms: toBoard(rows) };
  }

  async get(userId: string, planId: string, manager?: EntityManager): Promise<PlanDto> {
    const plan = await this.find(userId, planId, manager);
    if (!plan) throw planNotFound();
    return plan;
  }

  async create(userId: string, input: { name: string; programCode: string; cohortYear: number; terms?: BoardTerm[] }): Promise<PlanDto> {
    if (!(await this.onboarding.offers(input.programCode, input.cohortYear))) throw programNotOffered(input.programCode, input.cohortYear);
    const curriculumId = await this.curriculum.findCurriculumId(input.programCode, input.cohortYear);
    if (!curriculumId) throw noCurriculumForPlan();
    const terms = input.terms ?? [];
    const id = await this.db.transaction(async (tx) => {
      await lockAccountRow(tx, userId, ROW_LOCK.noKeyUpdate);
      if ((await tx.count(Plan, { where: { userId } })) >= MAX_PLANS_PER_USER) throw planLimitReached(MAX_PLANS_PER_USER);
      await this.checkBoard(curriculumId, terms, tx);
      const { identifiers } = await tx.insert(Plan, { userId, curriculumId, name: input.name });
      const planId = identifiers[0]!.id as string;
      await insertBoard(tx, planId, userId, terms);
      return planId;
    });
    return this.get(userId, id);
  }

  async rename(userId: string, planId: string, name: string): Promise<PlanDto> {
    const { affected } = await this.plans.update({ id: planId, userId }, { name });
    if (!affected) throw planNotFound();
    return this.get(userId, planId);
  }

  async duplicate(userId: string, planId: string, name?: string): Promise<PlanDto> {
    const id = await this.db.transaction(async (tx) => {
      const [source] = await tx.query(
        `SELECT p."curriculum_id", p."name"
         FROM "plans" p
         WHERE p."id" = $1 AND p."user_id" = $2 FOR SHARE OF p`,
        [planId, userId],
      );
      if (!source) throw planNotFound();
      await lockAccountRow(tx, userId, ROW_LOCK.noKeyUpdate);
      if ((await tx.count(Plan, { where: { userId } })) >= MAX_PLANS_PER_USER) throw planLimitReached(MAX_PLANS_PER_USER);
      const { identifiers } = await tx.insert(Plan, { userId, curriculumId: source.curriculum_id, name: name ?? source.name });
      const copyId = identifiers[0]!.id as string;
      await tx.query(
        `INSERT INTO "plan_placements" ("plan_id", "user_id", "term_year", "term_number", "position", "course_code", "requirement_group_id", "slot_credits")
         SELECT $1, "user_id", "term_year", "term_number", "position", "course_code", "requirement_group_id", "slot_credits"
         FROM "plan_placements" WHERE "plan_id" = $2`,
        [copyId, planId],
      );
      return copyId;
    });
    return this.get(userId, id);
  }

  async replacePlacements(userId: string, planId: string, terms: BoardTerm[], expectedUpdatedAt?: Date): Promise<PlanDto> {
    return this.db.transaction(async (tx) => {
      const [plan] = await tx.query('SELECT "curriculum_id", "updated_at" FROM "plans" WHERE "id" = $1 AND "user_id" = $2 FOR NO KEY UPDATE', [planId, userId]);
      if (!plan) throw planNotFound();
      if (expectedUpdatedAt && plan.updated_at.getTime() !== expectedUpdatedAt.getTime()) throw planChanged();
      await this.checkBoard(plan.curriculum_id, terms, tx);
      await tx.delete(PlanPlacement, { planId });
      await insertBoard(tx, planId, userId, terms);
      await tx.query('UPDATE "plans" SET "updated_at" = clock_timestamp() WHERE "id" = $1', [planId]);
      return this.get(userId, planId, tx);
    });
  }

  async withBoard(userId: string, planId: string, terms: BoardTerm[]): Promise<PlanDto> {
    const plan = await this.get(userId, planId);
    await this.checkBoard(plan.curriculum.id, terms);
    return { ...plan, terms };
  }

  async dropBoards(userId: string, planId: string, terms: BoardTerm[], placement: Placement, targets: Term[]): Promise<{ plan: PlanDto; boards: BoardTerm[][] }> {
    const seen = new Set(targets.map(termKey));
    if (seen.size !== targets.length) throw validationFailed('A target term is listed twice');
    const plan = await this.get(userId, planId);
    const boards = targets.map((to) => withPlacement(terms, placement, to));
    const problems = [...new Set(boards.flatMap(boardProblems))];
    if (problems.length) throw validationFailed(problems);
    await this.checkBoard(plan.curriculum.id, boards[0]!);
    return { plan, boards };
  }

  async delete(userId: string, planId: string): Promise<void> {
    const { affected } = await this.plans.delete({ id: planId, userId });
    if (!affected) throw planNotFound();
  }

  private async checkBoard(curriculumId: string, terms: readonly BoardTerm[], manager?: EntityManager): Promise<void> {
    const problems = boardProblems(terms);
    if (problems.length) throw validationFailed(problems);
    const codes = courseCodesOf(terms);
    const known = await this.curriculum.catalogCourses(codes, manager);
    const unknown = codes.filter((c) => !known.has(c));
    if (unknown.length) throw unknownCourses(unknown);
    const groups = groupIdsOf(terms);
    if (!groups.length) return;
    const own = await this.curriculum.requirementGroupIds(curriculumId, manager);
    const foreign = [...new Set(groups.filter((g) => !own.has(g)))];
    if (foreign.length) throw requirementGroupsNotInCurriculum(foreign);
  }
}

async function insertBoard(tx: EntityManager, planId: string, userId: string, terms: readonly BoardTerm[]): Promise<void> {
  const rows = toRows(planId, userId, terms);
  if (rows.length) await tx.insert(PlanPlacement, rows);
}

function preview(rows: readonly PlanPlacement[]): PlanPreviewDto {
  const byKey = new Map(rows.map((r) => toTerm(r.termYear, r.termNumber)).map((t) => [termKey(t), t]));
  const terms = [...byKey.values()].sort(compareTerms);
  const courseCount = rows.filter((r) => r.courseCode !== null).length;
  return { termCount: terms.length, courseCount, slotCount: rows.length - courseCount, firstTerm: terms[0] ?? null, lastTerm: terms.at(-1) ?? null };
}

function summary(plan: Plan): PlanSummaryDto {
  const curriculum = plan.curriculum;
  return {
    id: plan.id,
    name: plan.name,
    curriculum: { id: curriculum.id, code: curriculum.code, programCode: curriculum.program.code, cohortYear: curriculum.cohortYear },
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}
