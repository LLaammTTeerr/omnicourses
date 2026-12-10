import { Injectable } from '@nestjs/common';
import { fieldProblem, fieldProblemFailed } from '../common/api-errors.js';
import { Clock } from '../config/clock.js';
import { vietnamDate } from '../config/time.js';
import { CurriculumService } from '../curriculum/curriculum.service.js';
import { goalTermProblem, isInGoalTermWindow } from '../onboarding/onboarding-options.js';
import { NO_INTERNSHIP } from '../onboarding/onboarding.dto.js';
import { RulesService, rulesUnavailable } from '../rules/rules.service.js';
import { PLANNED_PROGRAMS, programNotSupported, unknownCourses } from './plan-errors.js';
import { generatePlan } from './plan-generator.js';
import type { GeneratedPlanDto, GeneratePlanDto } from './plan-generator.dto.js';

export const GOAL_TERM_WINDOW_RULE = 'inGoalTermWindow';
const GOAL_TERM_FIELDS = ['targetGraduationTerm', 'internshipTerm'] as const;

@Injectable()
export class PlanGeneratorService {
  constructor(
    private readonly rules: RulesService,
    private readonly catalog: CurriculumService,
    private readonly clock: Clock,
  ) {}

  async generate(userId: string, goal: GeneratePlanDto): Promise<GeneratedPlanDto> {
    this.refuseGoalTermsOutsideWindow(goal);
    const outcome = await this.rules.planningFor(userId);
    if (outcome.status !== 'ok') throw rulesUnavailable(outcome);
    if (!PLANNED_PROGRAMS.includes(outcome.rules.programCode)) throw programNotSupported(outcome.rules.programCode);
    await this.refuseUnknownCourses([...goal.coursesToTake, ...goal.coursesToAvoid]);
    return generatePlan({ ...outcome, goal });
  }

  private refuseGoalTermsOutsideWindow(goal: GeneratePlanDto): void {
    const today = vietnamDate(this.clock.now());
    for (const field of GOAL_TERM_FIELDS) {
      const term = goal[field];
      if (term && term !== NO_INTERNSHIP && !isInGoalTermWindow(term, today)) throw fieldProblemFailed(fieldProblem(field, GOAL_TERM_WINDOW_RULE, goalTermProblem(field, today)));
    }
  }

  private async refuseUnknownCourses(codes: readonly string[]): Promise<void> {
    const known = await this.catalog.catalogCourses(codes);
    const unknown = codes.filter((code) => !known.has(code));
    if (unknown.length) throw unknownCourses(unknown);
  }
}
