import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MailModule } from '../mail/mail.module.js';
import { OnboardingModule } from '../onboarding/onboarding.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { EmailLink } from './email-link.entity.js';
import { EmailVerificationService } from './email-verification.service.js';
import { Session } from './session.entity.js';
import { SignInAttempt } from './sign-in-attempt.entity.js';
import { AccountLockout } from './account-lockout.js';

@Module({
  imports: [TypeOrmModule.forFeature([EmailLink, Session, SignInAttempt]), MailModule, UsersModule, OnboardingModule],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, AccountLockout, EmailVerificationService],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
