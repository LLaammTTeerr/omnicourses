import { Injectable } from '@nestjs/common';
import { planGeneratorNotBuilt } from './plan-errors.js';
import type { GeneratedPlanDto, GeneratePlanDto } from './plan-generator.dto.js';

@Injectable()
export class PlanGeneratorService {
  generate(_userId: string, _goal: GeneratePlanDto): Promise<GeneratedPlanDto> {
    return Promise.reject(planGeneratorNotBuilt());
  }
}
