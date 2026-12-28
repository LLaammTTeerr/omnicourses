import { Controller, Delete, Param, Put } from '@nestjs/common';
import { ApiBody, ApiConflictResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto } from '../common/api-errors.js';
import { StrictBody, UuidParam } from '../common/api-requests.js';
import { User } from '../users/user.entity.js';
import { AdminErrors } from '../admin-access/admin-error-responses.js';
import { COHORT_PATH } from '../admin-access/admin-paths.js';
import { ReferencedItemDto } from './admin-errors.js';
import { LIST_CHANGED } from './curriculum-admin.controller.js';
import { CourseRegistrationRuleDto, ExpectedRegistrationRuleDto, GroupOptionsDto, SetGroupOptionsDto, SetRegistrationRuleDto } from './curriculum-admin.dto.js';
import { RegistrationRulesAdminService } from './registration-rules-admin.service.js';

@ApiTags('curriculum-admin')
@Authenticated()
@Controller()
export class RegistrationRulesAdminController {
  constructor(private readonly rules: RegistrationRulesAdminService) {}

  @Put(`${COHORT_PATH}/courses/:courseCode/registration-rule`)
  @ApiBody({ type: SetRegistrationRuleDto })
  @ApiOkResponse({ type: CourseRegistrationRuleDto, description: 'The recorded rule replaced the previous one (ADR 0022). The values are what a person entered; no rule is decided here. A rule that records nothing (no earliest term, no credit minimum, not the internship) clears the rule, as DELETE does, and answers registrationRule null.' })
  @ApiConflictResponse({ type: ReferencedItemDto, description: `\`duplicate_internship\`: another course of the curriculum is its internship; \`references\` names it. ${LIST_CHANGED}` })
  @AdminErrors()
  setRegistrationRule(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @Param('courseCode') courseCode: string,
    @StrictBody() dto: SetRegistrationRuleDto,
  ): Promise<CourseRegistrationRuleDto> {
    return this.rules.setRegistrationRule(user.id, programId, curriculumId, courseCode, dto);
  }

  @Delete(`${COHORT_PATH}/courses/:courseCode/registration-rule`)
  @ApiBody({ type: ExpectedRegistrationRuleDto, required: false })
  @ApiConflictResponse({ type: ApiErrorDto, description: LIST_CHANGED })
  @ApiOkResponse({ type: CourseRegistrationRuleDto, description: 'Back to no rule: the read API answers null.' })
  @AdminErrors()
  clearRegistrationRule(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @Param('courseCode') courseCode: string,
    @StrictBody() dto: ExpectedRegistrationRuleDto,
  ): Promise<CourseRegistrationRuleDto> {
    return this.rules.clearRegistrationRule(user.id, programId, curriculumId, courseCode, dto);
  }

  @Put(`${COHORT_PATH}/requirement-groups/:groupId/options`)
  @ApiBody({ type: SetGroupOptionsDto })
  @ApiOkResponse({ type: GroupOptionsDto, description: 'The recorded options replaced the previous ones (ADR 0022).' })
  @ApiConflictResponse({ type: ApiErrorDto, description: LIST_CHANGED })
  @AdminErrors()
  setGroupOptions(
    @CurrentUser() user: User,
    @UuidParam('programId') programId: string,
    @UuidParam('curriculumId') curriculumId: string,
    @UuidParam('groupId') groupId: string,
    @StrictBody() dto: SetGroupOptionsDto,
  ): Promise<GroupOptionsDto> {
    return this.rules.setGroupOptions(user.id, programId, curriculumId, groupId, dto);
  }
}
