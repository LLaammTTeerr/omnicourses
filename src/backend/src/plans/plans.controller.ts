import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiParam, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { DROP_PREVIEW_LIMIT, DROP_PREVIEW_THROTTLE } from '../auth/rate-limits.js';
import { ApiErrorDto, ValidationFailedDto } from '../common/api-errors.js';
import { StrictBody } from '../common/api-requests.js';
import { RulesService } from '../rules/rules.service.js';
import { User } from '../users/user.entity.js';
import { PlanGeneratorResponses, PlanNotFoundResponse } from './plan-errors.js';
import { GeneratedPlanDto, GeneratePlanDto } from './plan-generator.dto.js';
import { PlanGeneratorService } from './plan-generator.service.js';
import { PlanId } from './plan-id.js';
import { PlanDropReportsDto, PlanIssuesDto } from './plan-issues.dto.js';
import { CreatePlanDto, DuplicatePlanDto, PlanBoardDto, PlanDropPreviewDto, PlanDto, PlanListDto, RenamePlanDto, SavedPlanDto, SavePlanBoardDto } from './plans.dto.js';
import { PlansService } from './plans.service.js';

@ApiTags('plans')
@Authenticated()
@Controller('plans')
export class PlansController {
  constructor(
    private readonly plans: PlansService,
    private readonly rules: RulesService,
    private readonly generator: PlanGeneratorService,
  ) {}

  @Get()
  @ApiOkResponse({ type: PlanListDto, description: "The student's plans, without their placements." })
  async list(@CurrentUser() user: User): Promise<PlanListDto> {
    return { plans: await this.plans.list(user.id) };
  }

  @Post()
  @ApiCreatedResponse({ type: PlanDto })
  @ApiBadRequestResponse({
    type: ApiErrorDto,
    description:
      '`program_not_offered`: onboarding does not offer this program and cohort to students (message "Onboarding does not offer {program} {cohort} to students"). `curriculum_not_found`: no curriculum for this program and cohort. `plan_limit_reached`: the student keeps the most plans allowed. `validation_failed`, `unknown_course`, `requirement_group_not_in_curriculum`: a placement is invalid, as for PUT /plans/{id}/placements. Nothing is saved.',
  })
  create(@CurrentUser() user: User, @Body() dto: CreatePlanDto): Promise<PlanDto> {
    return this.plans.create(user.id, dto);
  }

  @Post('generate')
  @HttpCode(200)
  @ApiBody({ type: GeneratePlanDto })
  @ApiOkResponse({
    type: GeneratedPlanDto,
    description:
      "A plan built for the planning goal sent, against the student's own curriculum and transcript (ADR 0006). The planner chooses where each course goes; the rule engine decides whether it may go there. Nothing is saved: to keep the plan, POST /plans with a name, programCode, cohortYear and the terms, `reason` taken off each placement.",
  })
  @ApiBadRequestResponse({
    type: ValidationFailedDto,
    description:
      '`validation_failed`: the planning goal is invalid, a target or internship term outside the range onboarding takes (rule `inGoalTermWindow`) and a course on both lists (rule `notInCoursesToTake`) and a field the goal does not have (rule `whitelistValidation`) included, each in `fieldErrors`. `unknown_course`: a code the catalog does not have.',
  })
  @PlanGeneratorResponses()
  generate(@CurrentUser() user: User, @StrictBody() dto: GeneratePlanDto): Promise<GeneratedPlanDto> {
    return this.generator.generate(user.id, dto);
  }

  @Get(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PlanDto })
  @PlanNotFoundResponse()
  get(@CurrentUser() user: User, @PlanId() id: string): Promise<PlanDto> {
    return this.plans.get(user.id, id);
  }

  @Get(':id/issues')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({
    type: PlanIssuesDto,
    description:
      "The rule engine's check of the plan against its curriculum and the student's transcript: prerequisites, offering terms, credit caps, repeats and coverage, each with its citation. Unrecorded data is reported as unknown, never as a pass or a fail. Nothing here blocks saving.",
  })
  @PlanNotFoundResponse()
  async issuesOf(@CurrentUser() user: User, @PlanId() id: string): Promise<PlanIssuesDto> {
    const plan = await this.plans.get(user.id, id);
    return this.rules.issuesFor(plan, user.id);
  }

  @Post(':id/issues')
  @HttpCode(200)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({
    type: PlanIssuesDto,
    description:
      "The rule engine's check of the plan with the board sent in place of its saved one, as GET /plans/{id}/issues reports it. Nothing is saved: the planner asks this while a course is dragged, to show what each term would say.",
  })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'A term or placement is invalid, as for PUT /plans/{id}/placements (`validation_failed`, `unknown_course`, `requirement_group_not_in_curriculum`).' })
  @PlanNotFoundResponse()
  async previewIssues(@CurrentUser() user: User, @PlanId() id: string, @Body() dto: PlanBoardDto): Promise<PlanIssuesDto> {
    const plan = await this.plans.withBoard(user.id, id, dto.terms);
    return this.rules.issuesFor(plan, user.id);
  }

  @Post(':id/issues/drops')
  @HttpCode(200)
  @Throttle(DROP_PREVIEW_THROTTLE)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({
    type: PlanDropReportsDto,
    description:
      "The rule engine's check of the board sent with the placement dropped on each target term, one report per target, as POST /plans/{id}/issues reports one board. Nothing is saved. The planner asks this once when a course is picked up, instead of once per term, so a drag costs one request against the rate limit.",
  })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'A term, placement or target is invalid, or a board with the drop would be refused by PUT /plans/{id}/placements (`validation_failed`, `unknown_course`, `requirement_group_not_in_curriculum`).' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: `\`too_many_requests\`: more than ${DROP_PREVIEW_LIMIT.limit} drag previews a minute from one student` })
  @PlanNotFoundResponse()
  async previewDrops(@CurrentUser() user: User, @PlanId() id: string, @Body() dto: PlanDropPreviewDto): Promise<PlanDropReportsDto> {
    const { plan, boards } = await this.plans.dropBoards(user.id, id, dto.terms, dto.placement, dto.targets);
    const reports = await this.rules.issuesForBoards(plan, boards, user.id);
    return { reports: dto.targets.map((term, i) => ({ term, issues: reports[i]! })) };
  }

  @Patch(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PlanDto, description: 'The renamed plan.' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: '`validation_failed`: the name is empty or longer than 100 characters.' })
  @PlanNotFoundResponse()
  rename(@CurrentUser() user: User, @PlanId() id: string, @Body() dto: RenamePlanDto): Promise<PlanDto> {
    return this.plans.rename(user.id, id, dto.name);
  }

  @Post(':id/duplicate')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCreatedResponse({ type: PlanDto, description: 'The new copy; the original is unchanged.' })
  @ApiBadRequestResponse({
    type: ApiErrorDto,
    description:
      "`program_not_offered`: onboarding does not offer the plan's program and cohort to students: the copy would be a new plan on it. The original stays readable and editable. `plan_limit_reached`: the student keeps the most plans allowed. Nothing is saved.",
  })
  @PlanNotFoundResponse()
  duplicate(@CurrentUser() user: User, @PlanId() id: string, @Body() dto: DuplicatePlanDto): Promise<PlanDto> {
    return this.plans.duplicate(user.id, id, dto.name);
  }

  @Put(':id/placements')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: SavedPlanDto, description: "The board replaces every placement of the plan. The answer carries the rule engine's check of the saved board." })
  @ApiBadRequestResponse({
    type: ApiErrorDto,
    description:
      'A term or placement is invalid or a course is placed twice (`validation_failed`), a code is not in the catalog (`unknown_course`), or a slot names a group outside the plan’s curriculum (`requirement_group_not_in_curriculum`); nothing is changed.',
  })
  @PlanNotFoundResponse()
  @ApiConflictResponse({ type: ApiErrorDto, description: '`plan_changed`: the plan changed after `expectedUpdatedAt`, for example on another device; nothing is changed. Load the plan again.' })
  async replacePlacements(@CurrentUser() user: User, @PlanId() id: string, @Body() dto: SavePlanBoardDto): Promise<SavedPlanDto> {
    const plan = await this.plans.replacePlacements(user.id, id, dto.terms, dto.expectedUpdatedAt);
    return { ...plan, check: await this.rules.issuesFor(plan, user.id) };
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({ description: 'The plan and its placements are deleted. It cannot be undone; the UI asks first.' })
  @PlanNotFoundResponse()
  async delete(@CurrentUser() user: User, @PlanId() id: string): Promise<void> {
    await this.plans.delete(user.id, id);
  }
}
