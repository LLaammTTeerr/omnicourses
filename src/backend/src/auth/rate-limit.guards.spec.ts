import { ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getStorageToken, ThrottlerGuard, ThrottlerModule, ThrottlerStorage } from '@nestjs/throttler';
import { beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { User } from '../users/user.entity.js';
import { AddressThrottlerGuard, RequesterThrottlerGuard } from './rate-limit.guards.js';
import { ADDRESS_FLOOD_CEILING, REQUESTER_LIMIT, THROTTLERS } from './rate-limits.js';

const CAMPUS = '203.0.113.50';
const ELSEWHERE = '198.51.100.20';

class PlansController {
  save(): void {}
}

function requestFrom(ip: string, userId?: string): ExecutionContext {
  const request = { ip, headers: {}, user: userId ? ({ id: userId } as User) : undefined };
  const response = { header: vi.fn() };
  return {
    getHandler: () => PlansController.prototype.save,
    getClass: () => PlansController,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
  } as unknown as ExecutionContext;
}

describe('rate limit guards', () => {
  let increment: MockInstance<ThrottlerStorage['increment']>;
  let addressGuard: AddressThrottlerGuard;
  let requesterGuard: RequesterThrottlerGuard;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(THROTTLERS)],
      providers: [AddressThrottlerGuard, RequesterThrottlerGuard],
    }).compile();
    await moduleRef.init();
    increment = vi.spyOn(moduleRef.get<ThrottlerStorage>(getStorageToken()), 'increment');
    addressGuard = moduleRef.get(AddressThrottlerGuard);
    requesterGuard = moduleRef.get(RequesterThrottlerGuard);
  });

  const counted = async (guard: ThrottlerGuard, context: ExecutionContext) => {
    increment.mockClear();
    await guard.canActivate(context);
    return increment.mock.calls.map(([key, , limit, , name]) => ({ key, limit, name }));
  };

  it('counts only the flood ceiling before sign-in, keyed by address', async () => {
    const [first] = await counted(addressGuard, requestFrom(CAMPUS, 'student-a'));
    const [second] = await counted(addressGuard, requestFrom(CAMPUS, 'student-b'));
    expect(first).toEqual({ key: second!.key, limit: ADDRESS_FLOOD_CEILING.limit, name: ADDRESS_FLOOD_CEILING.name });
  });

  it('counts only the per-student limit after sign-in, keyed by the student', async () => {
    const calls = await counted(requesterGuard, requestFrom(CAMPUS, 'student-a'));
    const [elsewhere] = await counted(requesterGuard, requestFrom(ELSEWHERE, 'student-a'));
    const [classmate] = await counted(requesterGuard, requestFrom(CAMPUS, 'student-b'));
    expect(calls).toEqual([{ key: elsewhere!.key, limit: REQUESTER_LIMIT.limit, name: REQUESTER_LIMIT.name }]);
    expect(classmate!.key).not.toBe(elsewhere!.key);
  });

  it('keys a request without a signed-in student by its address', async () => {
    const [first] = await counted(requesterGuard, requestFrom(CAMPUS));
    const [again] = await counted(requesterGuard, requestFrom(CAMPUS));
    const [elsewhere] = await counted(requesterGuard, requestFrom(ELSEWHERE));
    expect(first!.key).toBe(again!.key);
    expect(first!.key).not.toBe(elsewhere!.key);
  });
});
