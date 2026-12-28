import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OnboardingModule } from '../onboarding/onboarding.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { Session } from './session.entity.js';
import { SignInAttempt } from './sign-in-attempt.entity.js';
import { AccountLockout } from './account-lockout.js';

@Module({
  imports: [TypeOrmModule.forFeature([Session, SignInAttempt]), UsersModule, OnboardingModule],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, AccountLockout],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
