import { INestApplication } from '@nestjs/common';
import { Test, TestingModule, TestingModuleBuilder } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AccountPurgeService } from '../../src/account/account-purge.service.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/bootstrap.js';
import { migrate } from '../../src/database/data-source.js';
import { NotificationSchedule } from '../../src/notifications/notification-schedule.js';
import { watchClientErrors } from './coded-errors.js';

const JOBS_STARTED_AT_BOOT = [AccountPurgeService, NotificationSchedule];

function skipJobsStartedAtBoot(moduleRef: TestingModule): void {
  for (const job of JOBS_STARTED_AT_BOOT) moduleRef.get(job).onApplicationBootstrap = () => undefined;
}

export async function bootApp(override: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder): Promise<INestApplication> {
  const moduleRef = await override(Test.createTestingModule({ imports: [AppModule] })).compile();
  skipJobsStartedAtBoot(moduleRef);
  const app = moduleRef.createNestApplication();
  try {
    watchClientErrors(app);
    configureApp(app);
    await migrate(app.get(DataSource));
    await app.init();
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
}
