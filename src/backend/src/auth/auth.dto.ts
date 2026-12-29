import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { RequiredTextField } from '../common/field-validators.js';
import { OnboardingDto } from '../onboarding/onboarding.dto.js';
import { UserDto } from '../users/user.dto.js';
import { DISPLAY_NAME_MAX_LENGTH, EMAIL_MAX_LENGTH } from '../users/user.entity.js';
import { TOKEN } from './tokens.js';

export const PASSWORD_MAX_LENGTH = 128;
const PASSWORD_MIN_LENGTH = 10;

const normalizeEmail = ({ value }: { value: unknown }) => (typeof value === 'string' && value.isWellFormed() ? value.trim().toLowerCase() : null);

export class SignUpDto {
  @ApiProperty({ example: 'student@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(EMAIL_MAX_LENGTH)
  email!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH, example: 'correct horse battery' })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;

  @RequiredTextField({ example: 'Nguyễn Văn A', maxLength: DISPLAY_NAME_MAX_LENGTH })
  displayName!: string;

  @ApiProperty({ description: 'Consent to the terms and the privacy notice. Must be true.', example: true })
  @Equals(true, { message: 'acceptedTerms must be true' })
  acceptedTerms!: boolean;
}

export class SignInDto {
  @ApiProperty({ example: 'student@example.com' })
  @Transform(normalizeEmail)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'correct horse battery' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;
}

export class ConfirmEmailDto {
  @ApiProperty({ pattern: TOKEN.source, description: 'The part of the emailed link after `#`.' })
  @Matches(TOKEN)
  @IsString()
  token!: string;
}

export class AuthResultDto {
  @ApiProperty({ description: 'Bearer token. Send as `Authorization: Bearer <token>`.' })
  token!: string;

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: Date;

  @ApiProperty({ type: UserDto })
  user!: UserDto;

  @ApiProperty({ description: 'True when this sign-in cancelled a pending account deletion; tell the student.' })
  accountRestored!: boolean;

  @ApiProperty({ type: OnboardingDto, description: 'The answers GET /users/me/onboarding returns, sent here so a page that only asks whether onboarding is finished needs no second request.' })
  onboarding!: OnboardingDto;

  @ApiProperty({ description: 'True when the email is not verified and this server can send mail: offer to send the link.' })
  emailVerificationOffered!: boolean;
}

export class SessionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: String, nullable: true })
  userAgent!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt!: Date;

  @ApiProperty({ type: String, format: 'date-time', required: false, description: 'Most recently recorded use, using the latest known time for older sessions.' })
  lastUsedAt?: Date;

  @ApiProperty({ description: 'True for the session making this request.' })
  current!: boolean;
}
