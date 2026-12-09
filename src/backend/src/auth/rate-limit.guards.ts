import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerLimitDetail } from '@nestjs/throttler';
import type { AuthenticatedRequest } from './auth.decorators.js';
import { ADDRESS_THROTTLER, REQUESTER_THROTTLER, STANDARD_RETRY_AFTER } from './rate-limits.js';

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

  protected override throwThrottlingException(context: ExecutionContext, detail: ThrottlerLimitDetail): Promise<void> {
    this.setResponseHeader(this.getRequestResponse(context).res, STANDARD_RETRY_AFTER, detail.timeToBlockExpire);
    return super.throwThrottlingException(context, detail);
  }
}

@Injectable()
export class RequesterThrottlerGuard extends SingleThrottlerGuard {
  protected readonly throttlerName = REQUESTER_THROTTLER;

  protected override getTracker(request: AuthenticatedRequest): Promise<string> {
    return request.user ? Promise.resolve(request.user.id) : super.getTracker(request);
  }
}
