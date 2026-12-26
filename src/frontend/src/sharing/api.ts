import type {
  PlanShareDto,
  PlanShareStateDto,
  SharedCombinedMinimumCoverageDto,
  SharedCurriculumDto,
  SharedGroupCoverageDto,
  SharedPlacementDto,
  SharedPlanCoverageDto,
  SharedPlanDto,
  SharedPlanIssueDto,
  SharedPlanTermDto,
  SharedProgramDto,
  SharePlanDto,
} from '../api-contract.generated.js';
import { HttpError, request, segment } from '../api.js';
import { requestAsUser } from '../auth/store.js';

export type SharePlanBody = SharePlanDto;
export type PlanShare = PlanShareDto;
export type PlanShareState = PlanShareStateDto;
export type SharedProgram = SharedProgramDto;
export type SharedCurriculum = SharedCurriculumDto;
export type SharedPlacement = SharedPlacementDto;
export type SharedPlanTerm = SharedPlanTermDto;
export type SharedPlanIssue = SharedPlanIssueDto;
export type SharedGroupCoverage = SharedGroupCoverageDto;
export type SharedCombinedMinimumCoverage = SharedCombinedMinimumCoverageDto;
export type SharedPlanCoverage = SharedPlanCoverageDto;
export type SharedPlan = SharedPlanDto;

const sharePath = (planId: string) => `/plans/${segment(planId)}/share`;

export const sharedPlanPath = (token: string) => `/shared/${segment(token)}`;

export const sharedPlanUrl = (token: string, origin = window.location.origin) => `${origin}${sharedPlanPath(token)}`;

export const fetchPlanShare = (planId: string) => requestAsUser<PlanShareState>('GET', sharePath(planId));

export const updatePlanShare = (planId: string, body: SharePlanBody = {}) =>
  requestAsUser<PlanShare>('PUT', sharePath(planId), { body });

export const stopPlanShare = (planId: string) => requestAsUser<void>('DELETE', sharePath(planId));

export async function fetchSharedPlan(token: string): Promise<SharedPlan | null> {
  try {
    return await request<SharedPlan>('GET', `/shared-plans/${segment(token)}`);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) return null;
    throw e;
  }
}
