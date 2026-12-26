import { Param } from '@nestjs/common';
import { ApiNotFoundResponse, ApiParam } from '@nestjs/swagger';
import { ApiErrorDto } from '../common/api-errors.js';
import { documentHandler, UuidOr404Pipe } from '../common/api-requests.js';
import { planNotFound } from './plan-errors.js';

const PLAN_NOT_FOUND = '`not_found`: no plan with this id among the signed-in student’s plans (another student’s plan included).';

export const PlanId = (): ParameterDecorator => (target, method, index) => {
  Param('id', new UuidOr404Pipe(planNotFound))(target, method, index);
  documentHandler(target, method, ApiParam({ name: 'id', format: 'uuid' }), ApiNotFoundResponse({ type: ApiErrorDto, description: PLAN_NOT_FOUND }));
};
