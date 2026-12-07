import { Injectable } from '@nestjs/common';
import { fieldProblem, fieldProblemFailed } from '../common/api-errors.js';
import { Clock } from '../config/clock.js';
import { vietnamDate } from '../config/time.js';
import { goalTermProblem, isInGoalTermWindow } from '../onboarding/onboarding-options.js';
import { planGeneratorNotBuilt } from './plan-errors.js';
import type { GeneratedPlanDto, GeneratePlanDto } from './plan-generator.dto.js';

export const GOAL_TERM_WINDOW_RULE = 'inGoalTermWindow';

@Injectable()
export class PlanGeneratorService {
  constructor(private readonly clock: Clock) {}

  async generate(_userId: string, goal: GeneratePlanDto): Promise<GeneratedPlanDto> {
    this.refuseTargetOutsideWindow(goal);
    throw planGeneratorNotBuilt();
  }

  private refuseTargetOutsideWindow({ targetGraduationTerm: target }: GeneratePlanDto): void {
    const today = vietnamDate(this.clock.now());
    if (target && !isInGoalTermWindow(target, today)) {
      throw fieldProblemFailed(fieldProblem('targetGraduationTerm', GOAL_TERM_WINDOW_RULE, goalTermProblem('targetGraduationTerm', today)));
    }
  }
}
