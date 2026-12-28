import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiConflictResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { ApiErrorDto } from '../common/api-errors.js';
import { RulesService, rulesUnavailable } from '../rules/rules.service.js';
import type { AuditOutcome, DegreeAudit } from '../rules/types.js';
import { toTerm } from '../terms/term.js';
import { TranscriptRowsDto } from '../transcript/transcript.dto.js';
import { User } from '../users/user.entity.js';
import { AuditQueryDto, AuditUnavailableDto, DegreeAuditDto } from './audit.dto.js';

function auditOrConflict(outcome: AuditOutcome): DegreeAudit {
  if (outcome.status !== 'ok') throw rulesUnavailable(outcome);
  return outcome.audit;
}

@ApiTags('users')
@Authenticated()
@ApiConflictResponse({
  type: AuditUnavailableDto,
  description:
    'onboarding_required: onboarding is not finished, so there is no program and cohort; send the student to onboarding. curriculum_not_found: no curriculum for the chosen program and cohort.',
})
@Controller('users/me/audit')
export class AuditController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  @ApiOkResponse({
    type: DegreeAuditDto,
    description: "The student's transcript against the curriculum of their onboarding program and cohort. With asOfYear and asOfNumber, only the transcript rows up to that term count.",
  })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Only one of asOfYear and asOfNumber, or a value out of range' })
  async get(@CurrentUser() user: User, @Query() query: AuditQueryDto): Promise<DegreeAuditDto> {
    const asOf = query.asOfYear === undefined || query.asOfNumber === undefined ? null : toTerm(query.asOfYear, query.asOfNumber);
    return auditOrConflict(await this.rules.auditFor(user.id, asOf));
  }

  @Post('preview')
  @HttpCode(200)
  @ApiOkResponse({ type: DegreeAuditDto, description: 'What `GET /users/me/audit` answers once these rows are the saved transcript. Nothing is saved.' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'A row is invalid or incomplete, as when it is saved' })
  async preview(@CurrentUser() user: User, @Body() dto: TranscriptRowsDto): Promise<DegreeAuditDto> {
    return auditOrConflict(await this.rules.auditFor(user.id, null, dto.rows));
  }
}
