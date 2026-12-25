import { Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBody, ApiConflictResponse, ApiCreatedResponse, ApiExtraModels, ApiNoContentResponse, ApiOkResponse, ApiTags, getSchemaPath } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto, clientErrorCode, ValidationFailedDto } from '../common/api-errors.js';
import { StrictBody, UuidParam } from '../common/api-requests.js';
import { COMMON_ERROR_CODES } from '../common/error-codes.js';
import { User } from '../users/user.entity.js';
import { PrerequisiteCycleDto, ReferencedItemDto } from './admin-errors.js';
import { AdminErrors } from '../admin-access/admin-error-responses.js';
import {
  AdminProgramListDto,
  CreateRequirementGroupDto,
  ExpectedPrerequisitesDto,
  ExpectedTermsDto,
  OfferingTermsDto,
  PrerequisitesDto,
  RequirementGroupAdminDto,
  SetOfferingTermsDto,
  SetPrerequisitesDto,
  UpdateRequirementGroupDto,
} from './curriculum-admin.dto.js';
import { UserGrantsDto } from './access-admin.dto.js';
import { CurriculumAdminService } from './curriculum-admin.service.js';

export const LIST_CHANGED = '`list_changed`: `expected` was sent and the recorded value differs from it';
export const COHORT_PATH = 'admin/programs/:programId/cohorts/:curriculumId';
const BODY_NOT_JSON = clientErrorCode(HttpStatus.BAD_REQUEST, 'Unexpected end of JSON input');

@ApiTags('curriculum-admin')
@Authenticated()
@Controller()
export class CurriculumAdminController {
  constructor(private readonly admin: CurriculumAdminService) {}

  @Get('admin/programs')
  @ApiOkResponse({ type: AdminProgramListDto, description: 'The programs the caller may administer, with their cohorts; empty without a grant.' })
  async programs(@CurrentUser() user: User): Promise<AdminProgramListDto> {
    return { programs: await this.admin.editablePrograms(user.id) };
  }

  @Get('admin/grants')
  @ApiOkResponse({
    type: UserGrantsDto,
    description: "The caller's own program grants and global permissions; empty lists without a grant. Never another user's.",
  })
  grants(@CurrentUser() user: User): Promise<UserGrantsDto> {
    return this.admin.ownGrants(user.id);
  }

  @Post(`${COHORT_PATH}/requirement-groups`)
  @ApiBody({ type: CreateRequirementGroupDto })
  @ApiCreatedResponse({ type: RequirementGroupAdminDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`duplicate_name`: the cohort has a group with this name' })
  @AdminErrors()
  createGroup(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @StrictBody() dto: CreateRequirementGroupDto,
  ): Promise<RequirementGroupAdminDto> {
    return this.admin.createGroup(user.id, programId, curriculumId, dto);
  }

  @Patch(`${COHORT_PATH}/requirement-groups/:groupId`)
  @ApiBody({ type: UpdateRequirementGroupDto })
  @ApiOkResponse({ type: RequirementGroupAdminDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`duplicate_name`' })
  @AdminErrors()
  updateGroup(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @UuidParam('groupId') groupId: string,
    @StrictBody() dto: UpdateRequirementGroupDto,
  ): Promise<RequirementGroupAdminDto> {
    return this.admin.updateGroup(user.id, programId, curriculumId, groupId, dto);
  }

  @Delete(`${COHORT_PATH}/requirement-groups/:groupId`)
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'Deleted.' })
  @ApiConflictResponse({ type: ReferencedItemDto, description: '`referenced_item`: the group still links courses, or saved plans use it (`references` gives their count, never a plan or a student)' })
  @AdminErrors()
  deleteGroup(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @UuidParam('groupId') groupId: string,
  ): Promise<void> {
    return this.admin.deleteGroup(user.id, programId, curriculumId, groupId);
  }

  @Put(`${COHORT_PATH}/requirement-groups/:groupId/courses/:courseCode`)
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'The course is in the group (linked now, or already).' })
  @AdminErrors()
  linkCourse(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @UuidParam('groupId') groupId: string,
    @Param('courseCode') courseCode: string,
  ): Promise<void> {
    return this.admin.linkCourse(user.id, programId, curriculumId, groupId, courseCode);
  }

  @Delete(`${COHORT_PATH}/requirement-groups/:groupId/courses/:courseCode`)
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'The course left this group; the catalog course and its other links stay.' })
  @ApiConflictResponse({ type: ReferencedItemDto, description: '`referenced_item`: the course would leave the curriculum while its rules name it' })
  @AdminErrors()
  unlinkCourse(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @UuidParam('groupId') groupId: string,
    @Param('courseCode') courseCode: string,
  ): Promise<void> {
    return this.admin.unlinkCourse(user.id, programId, curriculumId, groupId, courseCode);
  }

  @Put(`${COHORT_PATH}/courses/:courseCode/prerequisites`)
  @ApiConflictResponse({ type: ApiErrorDto, description: LIST_CHANGED })
  @ApiBody({ type: SetPrerequisitesDto })
  @ApiOkResponse({ type: PrerequisitesDto, description: 'The recorded list replaced the previous one.' })
  @ApiExtraModels(PrerequisiteCycleDto)
  @ApiBadRequestResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(PrerequisiteCycleDto) },
        { allOf: [{ $ref: getSchemaPath(ValidationFailedDto) }, { properties: { code: { type: 'string', enum: [COMMON_ERROR_CODES.validationFailed] } } }] },
        { allOf: [{ $ref: getSchemaPath(ApiErrorDto) }, { properties: { code: { type: 'string', enum: [BODY_NOT_JSON] } } }] },
      ],
    },
    description: '`prerequisite_cycle` names the cycle; `validation_failed` for a code outside the curriculum; `bad_request` for a body that is not JSON',
  })
  @AdminErrors()
  setPrerequisites(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @Param('courseCode') courseCode: string,
    @StrictBody() dto: SetPrerequisitesDto,
  ): Promise<PrerequisitesDto> {
    return this.admin.setPrerequisites(user.id, programId, curriculumId, courseCode, dto);
  }

  @Delete(`${COHORT_PATH}/courses/:courseCode/prerequisites`)
  @ApiBody({ type: ExpectedPrerequisitesDto, required: false })
  @ApiConflictResponse({ type: ApiErrorDto, description: LIST_CHANGED })
  @ApiOkResponse({ type: PrerequisitesDto, description: 'Back to not recorded: the read API answers null.' })
  @AdminErrors()
  clearPrerequisites(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @Param('courseCode') courseCode: string,
    @StrictBody() dto: ExpectedPrerequisitesDto,
  ): Promise<PrerequisitesDto> {
    return this.admin.clearPrerequisites(user.id, programId, curriculumId, courseCode, dto);
  }

  @Put(`${COHORT_PATH}/courses/:courseCode/offering-terms`)
  @ApiConflictResponse({ type: ApiErrorDto, description: LIST_CHANGED })
  @ApiBody({ type: SetOfferingTermsDto })
  @ApiOkResponse({ type: OfferingTermsDto, description: 'The recorded terms replaced the previous ones.' })
  @AdminErrors()
  setOfferingTerms(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @Param('courseCode') courseCode: string,
    @StrictBody() dto: SetOfferingTermsDto,
  ): Promise<OfferingTermsDto> {
    return this.admin.setOfferingTerms(user.id, programId, curriculumId, courseCode, dto);
  }

  @Delete(`${COHORT_PATH}/courses/:courseCode/offering-terms`)
  @ApiBody({ type: ExpectedTermsDto, required: false })
  @ApiConflictResponse({ type: ApiErrorDto, description: LIST_CHANGED })
  @ApiOkResponse({ type: OfferingTermsDto, description: 'Back to not recorded: the read API answers null.' })
  @AdminErrors()
  clearOfferingTerms(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @Param('courseCode') courseCode: string,
    @StrictBody() dto: ExpectedTermsDto,
  ): Promise<OfferingTermsDto> {
    return this.admin.clearOfferingTerms(user.id, programId, curriculumId, courseCode, dto);
  }
}
