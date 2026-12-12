import { Body, Controller, Delete, Get, Header, HttpCode } from '@nestjs/common';
import { ApiAcceptedResponse, ApiBadRequestResponse, ApiForbiddenResponse, ApiOkResponse, ApiTags, ApiTooManyRequestsResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PASSWORD_REFUSALS } from '../auth/auth-errors.js';
import { Authenticated, CurrentUser } from '../auth/auth.decorators.js';
import { PASSWORD_LIMIT } from '../auth/rate-limits.js';
import { ApiErrorDto, ValidationFailedDto } from '../common/api-errors.js';
import { User } from '../users/user.entity.js';
import { AccountExportDto, DeleteAccountDto, DeletionScheduledDto } from './account.dto.js';
import { AccountService } from './account.service.js';

@ApiTags('users')
@Authenticated()
@Controller('users/me')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('export')
  @Header('Content-Disposition', 'attachment; filename="omnicourse-account.json"')
  @ApiOkResponse({ type: AccountExportDto, description: 'Everything OmniCourse holds about the signed-in user, as a JSON download.' })
  export(@CurrentUser() user: User): Promise<AccountExportDto> {
    return this.account.export(user.id);
  }

  @Delete()
  @HttpCode(202)
  @Throttle(PASSWORD_LIMIT)
  @ApiAcceptedResponse({ type: DeletionScheduledDto, description: 'Signed out everywhere; purged after the grace period unless the user signs in again.' })
  @ApiBadRequestResponse({ type: ValidationFailedDto, description: '`validation_failed`: no password, or any other field in the body' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: '`wrong_password`: wrong password' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: PASSWORD_REFUSALS })
  delete(@CurrentUser() user: User, @Body() dto: DeleteAccountDto): Promise<DeletionScheduledDto> {
    return this.account.requestDeletion(user, dto.password);
  }
}
