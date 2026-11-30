import { Param } from '@nestjs/common';
import { UuidOr404Pipe } from '../common/api-requests.js';
import { planNotFound } from './plan-errors.js';

export const PlanId = () => Param('id', new UuidOr404Pipe(planNotFound));
