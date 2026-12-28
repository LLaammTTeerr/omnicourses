import { Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiConflictResponse, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto } from '../common/api-errors.js';
import { StrictBody, UuidParam } from '../common/api-requests.js';
import { User } from '../users/user.entity.js';
import { AdminErrors } from '../admin-access/admin-error-responses.js';
import { COHORT_PATH, PROGRAM_PATH, PROGRAMS_PATH } from '../admin-access/admin-paths.js';
import { CohortDetailsDto, CohortListDto, CreateCohortDto, CreateProgramDto, ProgramDetailsDto, UpdateCohortDto, UpdateProgramDto } from './program-admin.dto.js';
import { ProgramAdminService } from './program-admin.service.js';

@ApiTags('curriculum-admin')
@Authenticated()
@Controller()
export class ProgramAdminController {
  constructor(private readonly programs: ProgramAdminService) {}

  @Post(PROGRAMS_PATH)
  @AdminErrors({ notFound: false })
  @ApiCreatedResponse({ type: ProgramDetailsDto, description: 'Created, with the training type the body sent, or none. The creator gets no grant on it: an access manager grants the program to its administrator.' })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`duplicate_code`: a program has this code already; nothing is saved' })
  createProgram(@CurrentUser() user: User, @StrictBody() dto: CreateProgramDto): Promise<ProgramDetailsDto> {
    return this.programs.createProgram(user.id, dto);
  }

  @Patch(PROGRAM_PATH)
  @AdminErrors()
  @ApiOkResponse({ type: ProgramDetailsDto, description: 'Saved. A body that names the code or the training type is refused with 400, not ignored.' })
  updateProgram(@CurrentUser() user: User, @UuidParam('programId') programId: string, @StrictBody() dto: UpdateProgramDto): Promise<ProgramDetailsDto> {
    return this.programs.updateProgram(user.id, programId, dto);
  }

  @Get(`${PROGRAM_PATH}/cohorts`)
  @AdminErrors()
  @ApiOkResponse({ type: CohortListDto })
  async listCohorts(@CurrentUser() user: User, @UuidParam('programId') programId: string): Promise<CohortListDto> {
    return { cohorts: await this.programs.listCohorts(user.id, programId) };
  }

  @Post(`${PROGRAM_PATH}/cohorts`)
  @AdminErrors()
  @ApiCreatedResponse({ type: CohortDetailsDto, description: 'Created empty: no requirement group, link or rule, and no credit total. No other cohort changes.' })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`duplicate_cohort`: the program has a cohort of this year. `duplicate_code`: a curriculum has this code. Nothing is saved.' })
  createCohort(@CurrentUser() user: User, @UuidParam('programId') programId: string, @StrictBody() dto: CreateCohortDto): Promise<CohortDetailsDto> {
    return this.programs.createCohort(user.id, programId, dto);
  }

  @Get(COHORT_PATH)
  @AdminErrors()
  @ApiOkResponse({ type: CohortDetailsDto })
  getCohort(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
  ): Promise<CohortDetailsDto> {
    return this.programs.getCohort(user.id, programId, curriculumId);
  }

  @Patch(COHORT_PATH)
  @AdminErrors()
  @ApiOkResponse({ type: CohortDetailsDto, description: 'Saved. A body that names the program, the cohort year or the code is refused with 400, not ignored.' })
  updateCohort(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @StrictBody() dto: UpdateCohortDto,
  ): Promise<CohortDetailsDto> {
    return this.programs.updateCohort(user.id, programId, curriculumId, dto);
  }
}
