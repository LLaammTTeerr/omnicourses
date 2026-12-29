import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ApiErrorDto, validationFailed, ValidationFailedDto } from '../common/api-errors.js';
import { SECOND_MS } from '../config/time.js';
import { User } from '../users/user.entity.js';
import { EMAIL_LIMIT_TEXT, PASSWORD_REFUSALS } from './auth-errors.js';
import { AcceptsPreviousToken, Authenticated, CurrentSession, CurrentUser, Public } from './auth.decorators.js';
import { AuthResultDto, ConfirmEmailDto, SessionDto, SignInDto, SignUpDto } from './auth.dto.js';
import { AuthService, REFRESH_GRACE_MS } from './auth.service.js';
import { EmailVerificationService } from './email-verification.service.js';
import { PASSWORD_LIMIT } from './rate-limits.js';
import { Session } from './session.entity.js';

const OPTIONAL_USER_AGENT = { name: 'user-agent', required: false, description: 'Names the device in the list of sessions when present.' };

@ApiTags('auth')
@ApiTooManyRequestsResponse({ type: ApiErrorDto, description: '`too_many_requests`: rate limit exceeded' })
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly emailVerification: EmailVerificationService,
  ) {}

  @Public()
  @Throttle(PASSWORD_LIMIT)
  @Post('sign-up')
  @ApiHeader(OPTIONAL_USER_AGENT)
  @ApiCreatedResponse({ type: AuthResultDto })
  @ApiBadRequestResponse({ type: ValidationFailedDto, description: '`validation_failed`: a malformed email, a password of the wrong length or terms not accepted' })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`email_taken`: email already registered' })
  signUp(@Body() dto: SignUpDto, @Headers('user-agent') userAgent?: string): Promise<AuthResultDto> {
    return this.auth.signUp(dto, userAgent);
  }

  @Public()
  @Throttle(PASSWORD_LIMIT)
  @Post('sign-in')
  @HttpCode(200)
  @ApiHeader(OPTIONAL_USER_AGENT)
  @ApiBadRequestResponse({ type: ValidationFailedDto, description: '`validation_failed`: a malformed email, or an empty or too long password' })
  @ApiOkResponse({ type: AuthResultDto, description: 'Signing in during the deletion grace period cancels the deletion (`accountRestored: true`).' })
  @ApiUnauthorizedResponse({ type: ApiErrorDto, description: '`invalid_credentials`: invalid email or password' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: PASSWORD_REFUSALS })
  signIn(@Body() dto: SignInDto, @Headers('user-agent') userAgent?: string): Promise<AuthResultDto> {
    return this.auth.signIn(dto, userAgent);
  }

  @AcceptsPreviousToken()
  @Post('refresh')
  @HttpCode(200)
  @Authenticated()
  @ApiOkResponse({
    type: AuthResultDto,
    description:
      `New token. The token sent with this request stops working at once on every other route; this route still accepts it for ${REFRESH_GRACE_MS / SECOND_MS} seconds, so a reload during a refresh keeps the session.`,
  })
  refresh(@Req() req: Request, @CurrentSession() session: Session): Promise<AuthResultDto> {
    return this.auth.refresh(session, req.headers.authorization);
  }

  @Post('sign-out')
  @HttpCode(204)
  @Authenticated()
  @ApiNoContentResponse({ description: 'The current session is revoked.' })
  signOut(@CurrentSession() session: Session): Promise<void> {
    return this.auth.signOut(session);
  }

  @Post('email-verification')
  @HttpCode(204)
  @Authenticated()
  @ApiNoContentResponse({ description: 'The mail service accepted an email with a new link. Earlier links stop working.' })
  @ApiConflictResponse({ type: ApiErrorDto, description: '`email_already_verified`' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: `\`too_many_requests\`: rate limit exceeded. \`too_many_emails\`: ${EMAIL_LIMIT_TEXT}` })
  @ApiServiceUnavailableResponse({ description: 'This server sends no mail, or the mail service refused or did not answer' })
  sendVerification(@CurrentUser() user: User): Promise<void> {
    return this.emailVerification.sendAgain(user);
  }

  @Public()
  @Throttle(PASSWORD_LIMIT)
  @Post('email-verification/confirm')
  @HttpCode(204)
  @ApiNoContentResponse({ description: 'The email is verified and the link stops working.' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: '`email_link_invalid`: the link was used, replaced or has expired. `validation_failed`: the token is malformed' })
  confirmEmail(@Body() dto: ConfirmEmailDto): Promise<void> {
    return this.emailVerification.confirm(dto.token);
  }

  @Get('sessions')
  @Authenticated()
  @ApiOkResponse({ type: [SessionDto] })
  sessions(@CurrentUser() user: User, @CurrentSession() session: Session): Promise<SessionDto[]> {
    return this.auth.listSessions(user.id, session.id);
  }

  @Delete('sessions/others')
  @HttpCode(204)
  @Authenticated()
  @ApiNoContentResponse({ description: 'The other sessions of the signed-in user are revoked. The current session stays active.' })
  revokeOthers(@CurrentUser() user: User, @CurrentSession() session: Session): Promise<void> {
    return this.auth.revokeOtherSessions(user.id, session.id);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @Authenticated()
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({ description: 'The session is revoked.' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: '`validation_failed`: the id is not a UUID' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: '`not_found`: no live session of the signed-in user has this id' })
  revoke(@CurrentUser() user: User, @Param('id', new ParseUUIDPipe({ exceptionFactory: validationFailed })) id: string): Promise<void> {
    return this.auth.revoke(user.id, id);
  }
}
