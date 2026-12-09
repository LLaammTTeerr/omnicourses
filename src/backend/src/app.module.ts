import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthGuard } from './auth/auth.guard.js';
import { AddressThrottlerGuard, RequesterThrottlerGuard } from './auth/rate-limit.guards.js';
import { THROTTLERS } from './auth/rate-limits.js';
import { connectionOptions } from './database/data-source.js';
import { platformImports } from './features.js';

@Module({
  imports: [
    ThrottlerModule.forRoot(THROTTLERS),
    ...platformImports(TypeOrmModule.forRootAsync({ useFactory: () => ({ ...connectionOptions(), autoLoadEntities: true }) })),
  ],
  providers: [
    { provide: APP_GUARD, useClass: AddressThrottlerGuard },
    { provide: APP_GUARD, useExisting: AuthGuard },
    { provide: APP_GUARD, useClass: RequesterThrottlerGuard },
  ],
})
export class AppModule {}
