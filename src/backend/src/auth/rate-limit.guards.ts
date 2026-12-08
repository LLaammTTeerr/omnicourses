import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from './auth.decorators.js';
import { ADDRESS_THROTTLER, REQUESTER_THROTTLER } from './rate-limits.js';

abstract class SingleThrottlerGuard extends ThrottlerGuard {
  protected abstract readonly throttlerName: string;

  override async onModuleInit(): Promise<void> {
    await super.onModuleInit();
    this.throttlers = this.throttlers.filter(({ name }) => name === this.throttlerName);
  }
}

@Injectable()
export class AddressThrottlerGuard extends SingleThrottlerGuard {
  protected readonly throttlerName = ADDRESS_THROTTLER;
}

@Injectable()
export class RequesterThrottlerGuard extends SingleThrottlerGuard {
  protected readonly throttlerName = REQUESTER_THROTTLER;

  protected override getTracker(request: AuthenticatedRequest): Promise<string> {
    return request.user ? Promise.resolve(request.user.id) : super.getTracker(request);
  }
}
