import { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AccountPurgeService } from '../src/account/account-purge.service.js';
import { Clock } from '../src/config/clock.js';
import { NotificationSchedule } from '../src/notifications/notification-schedule.js';
import { bootApp } from './support/app.js';

const FAR_FUTURE_CLOCK = new Date('2029-06-01T00:00:00Z');

describe('booting the app for a test', () => {
  let app: INestApplication;
  let hourlyJobRuns: number;
  let notificationTicks: number;

  beforeAll(async () => {
    const hourlyJobs = vi.spyOn(AccountPurgeService.prototype, 'runHourlyJobs');
    const notificationTick = vi.spyOn(NotificationSchedule.prototype, 'tick');
    app = await bootApp((builder) => builder.overrideProvider(Clock).useValue({ now: () => FAR_FUTURE_CLOCK }));
    hourlyJobRuns = hourlyJobs.mock.calls.length;
    notificationTicks = notificationTick.mock.calls.length;
    hourlyJobs.mockRestore();
    notificationTick.mockRestore();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('does not run the hourly account jobs on the overridden clock', () => {
    expect(hourlyJobRuns).toBe(0);
  });

  it('does not run the notification schedule on the overridden clock', () => {
    expect(notificationTicks).toBe(0);
  });
});
